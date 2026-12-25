import {create} from '@bmoor/error';
import {Mapping, MappingSettings} from '@bmoor/path';
import {
	FieldReference,
	FieldType,
	Schema,
	reduceStructure,
} from '@bmoor/schema';

import type {ConvertFn} from './converter.interface.ts';
import {
	ModelExternalGenerics,
	ModelInterface,
	ModelInternalGenerics,
	ModelJSON,
	ModelSettings,
	ModelStorageGenerics,
} from './model.interface.ts';
import {ModelContextInterface} from './model/context.interface.ts';
import {
	ModelFieldInterface,
	ModelFieldJSON,
} from './model/field.interface.ts';
import {ModelField} from './model/field.ts';
import {convertPath} from './query/convert.ts';

function runHooks(obj, model: Model, action: string) {
	if ('hooks' in model.settings) {
		for (const row of Object.entries(model.settings.hooks)) {
			const fieldRef = row[0];
			const field = model.getField(fieldRef);
			const actor = row[1];

			let hooks;
			let hookArgs;
			if (typeof actor === 'string') {
				hooks = model.ctx.getHook(actor)[action];
				hookArgs = {};
			} else if (typeof actor === 'object' && 'ref' in actor) {
				hooks = model.ctx.getHook(actor.ref);
				hookArgs = actor.args;
			} else {
				hooks = actor[action];
				hookArgs = {};
			}

			if (!hooks) {
				continue;
			} else if (!Array.isArray(hooks)) {
				hooks = [hooks];
			}

			for (const hook of hooks) {
				const value = field.read(obj);
				const res = hook(value, hookArgs, field);

				if (res !== undefined) {
					field.write(obj, res);
				}
			}
		}
	}
}

function findConverter(
	model: Model,
	field: ModelFieldInterface,
	from: FieldType,
	to: FieldType,
): ConvertFn {
	const fn = model.ctx.getConverter(from, to);

	if (!fn) {
		throw create('no converter between field types', {
			code: 'BM_MODELING_NO_CONVERTER',
			context: {
				model: model.getReference(),
				field: field.getReference(),
				from,
				to,
			},
		});
	}

	return fn;
}

type OutsideField = {
	path: string;
	to: ConvertFn;
	from: ConvertFn;
};

// a type's own external is for one value, so its converters never see a list or a null
function convertEach(
	field: ModelFieldInterface,
	fn: ConvertFn,
): ConvertFn {
	// tags[] and isMany are the same list
	const isMany = field.getInfo().isMany && !field.getPath().endsWith('[]');

	function convert(value: unknown): unknown {
		if (value === undefined || value === null) {
			return value;
		} else {
			return fn(value);
		}
	}

	return function (value) {
		if (isMany && Array.isArray(value)) {
			return value.map(convert);
		} else {
			return convert(value);
		}
	};
}

// the fields that change on the outside because of their type, it doesn't take an
// external structure for that
function getOutsideFields(
	model: Model,
): Map<FieldReference, OutsideField> {
	const typing = model.ctx.getTyping();
	const rtn = new Map<FieldReference, OutsideField>();

	for (const field of model.getFields()) {
		const type = field.getType();
		const external = field.getExternalType();
		const info = typing.getType(type);

		if (info && external !== type && info.alias.external === external) {
			rtn.set(field.getReference(), {
				path: field.getPath(),
				to: convertEach(
					field,
					findConverter(model, field, type, external),
				),
				from: convertEach(
					field,
					findConverter(model, field, external, type),
				),
			});
		}
	}

	return rtn;
}

function countLists(path: string): number {
	return path.split('[]').length - 1;
}

function reduceMapings(
	model: Model,
	structure: Record<string, string>,
	target: 'storage' | 'external',
) {
	const from: MappingSettings[] = [];
	const to: MappingSettings[] = [];

	for (const [ref, path] of Object.entries(structure)) {
		const field = model.getField(ref);

		if (!field) {
			throw create('structure points to an unknown field', {
				code: 'BM_MODELING_UNKNOWN_FIELD',
				context: {
					model: model.getReference(),
					field: ref,
					target,
				},
			});
		}

		// without a list on both sides the values have nowhere to go, and there'd be no way
		// to match them up with the other properties of their item
		if (countLists(path) !== countLists(field.getPath())) {
			throw create('structure does not have the same lists', {
				code: 'BM_MODELING_LIST_MISMATCH',
				context: {
					model: model.getReference(),
					field: ref,
					target,
					path: field.getPath(),
					targetPath: path,
				},
			});
		}

		const fieldInfo = field.getInfo();
		const base = fieldInfo.type;

		const other = fieldInfo[target];
		const outside = model.outside.get(ref);

		let fromHook = null;
		let toHook = null;

		if (target === 'external' && outside) {
			fromHook = outside.from;
			toHook = outside.to;
		} else if (other !== undefined && base !== other) {
			fromHook = findConverter(model, field, other, base);
			toHook = findConverter(model, field, base, other);
		}

		from.push({
			from: path,
			to: field.getPath(),
			hook: fromHook,
		});

		to.push({
			from: field.getPath(),
			to: path,
			hook: toHook,
		});
	}

	// converting happens in the mapping, so a type without a path would never be used
	for (const field of model.getFields()) {
		const ref = field.getReference();
		const {type, [target]: other} = field.getInfo();
		// these get converted without a structure too
		const isOutside = target === 'external' && model.outside.has(ref);

		if (
			other !== undefined &&
			type !== other &&
			!isOutside &&
			!(ref in structure)
		) {
			throw create('converted field is not in the structure', {
				code: 'BM_MODELING_UNMAPPED_TYPE',
				context: {
					model: model.getReference(),
					field: ref,
					target,
					type: other,
				},
			});
		}
	}

	return {
		from: new Mapping(from),
		to: new Mapping(to),
	};
}

/***
 * A Model is all about the data's structure.  Actions to be performed against the model will
 * be in the service.
 ***/
export class Model<
	InternalT extends ModelInternalGenerics = ModelInternalGenerics,
	ExternalT extends ModelExternalGenerics = ModelExternalGenerics,
	StorageT extends ModelStorageGenerics = ModelStorageGenerics,
>
	extends Schema
	implements ModelInterface<InternalT, ExternalT, StorageT>
{
	ctx: ModelContextInterface;
	fields: Record<FieldReference, ModelFieldInterface>;
	externalPaths: Record<string, string>;
	storagePaths: Record<string, string>;
	settings: ModelJSON;

	outside: Map<FieldReference, OutsideField>;
	deflator: {
		from: Mapping;
		to: Mapping;
	};
	inflator: {
		from: Mapping;
		to: Mapping;
	};

	constructor(ctx: ModelContextInterface, settings: ModelSettings) {
		super(settings);

		this.ctx = ctx;

		for (const field of this.getFields()) {
			field.setTyping(ctx.getTyping());
		}

		this.outside = getOutsideFields(this);

		// always reduced, so the types get checked even when there's nothing to map
		const inflator = reduceMapings(this, this.externalPaths, 'external');
		if (Object.keys(this.externalPaths).length) {
			this.inflator = inflator;
		} else {
			this.inflator = null;
		}

		const deflator = reduceMapings(this, this.storagePaths, 'storage');
		if (Object.keys(this.storagePaths).length) {
			this.deflator = deflator;
		} else {
			this.deflator = null;
		}

		// reads, updates and deletes by id would match every row without one
		if (!this.getPrimaryFields().length) {
			throw create('model has no primary field', {
				code: 'BM_MODELING_NO_PRIMARY',
				context: {
					model: this.getReference(),
				},
			});
		}
	}

	defineFields() {
		const settings = this.settings;

		if ('external' in settings) {
			const reducedExternal = reduceStructure(settings['external']);
			this.externalPaths = reducedExternal.reduce((agg, {ref, path}) => {
				agg[ref] = path;
				return agg;
			}, {});
		} else {
			this.externalPaths = {};
		}

		if ('storage' in settings) {
			const reducedStorage = reduceStructure(settings['storage']);
			this.storagePaths = reducedStorage.reduce((agg, {ref, path}) => {
				agg[ref] = path;
				return agg;
			}, {});
		} else {
			this.storagePaths = {};
		}

		const fields: ModelFieldJSON[] = reduceStructure(
			settings.structure,
		).map((field) => {
			const info = settings.info[field.ref];

			if (!info) {
				throw create('field has no info', {
					code: 'BM_MODELING_NO_INFO',
					context: {
						model: this.getReference(),
						field: field.ref,
						path: field.path,
					},
				});
			}

			return Object.assign({}, field, {
				info,
				externalPath: this.externalPaths[field.ref],
				storagePath: this.storagePaths[field.ref],
			});
		});

		this.fields = {};
		fields.forEach((fieldSchema, dex) => {
			const field = new ModelField(fieldSchema);
			const ref = field.getReference() || 'field_' + dex;

			this.assignField(ref, field);
		});
	}

	getFields(): ModelFieldInterface[] {
		return Object.values(this.fields);
	}

	getField(ref: FieldReference): ModelFieldInterface {
		return this.fields[ref];
	}

	getPrimaryFields(): ModelFieldInterface[] {
		return <ModelFieldInterface[]>super.getPrimaryFields();
	}

	// an external structure hides the fields it leaves off, without one everything shows
	getExternalFields(): ModelFieldInterface[] {
		if (Object.keys(this.externalPaths).length) {
			return this.getFields().filter(
				(field) => field.getReference() in this.externalPaths,
			);
		} else {
			return this.getFields();
		}
	}

	inflate(obj: InternalT['structure']): ExternalT['structure'] {
		if (this.inflator) {
			return this.inflator.to.transform(obj);
		} else {
			return <unknown>(
				Array.from(this.outside.values()).reduce(
					(agg, {path, to}) => convertPath(agg, path, to),
					obj,
				)
			);
		}
	}

	fromInflated(obj: ExternalT['structure']): InternalT['structure'] {
		if (this.inflator) {
			return this.inflator.from.transform(obj);
		} else {
			// TODO: How to check it StructureT actually == DynamicObject?
			return <unknown>(
				Array.from(this.outside.values()).reduce(
					(agg, {path, from}) => convertPath(agg, path, from),
					obj,
				)
			);
		}
	}

	// one value of a field, for when it doesn't have a place in the external structure
	readExternal(field: ModelFieldInterface, value: unknown): unknown {
		const outside = this.outside.get(field.getReference());

		if (outside) {
			return outside.from(value);
		} else {
			return value;
		}
	}

	deflate(obj: InternalT['structure']): StorageT['structure'] {
		if (this.deflator) {
			return this.deflator.to.transform(obj);
		} else {
			return obj;
		}
	}

	implode(datum: InternalT['structure']): Record<string, unknown> {
		const rtn = {};

		for (const [key, field] of Object.entries(this.fields)) {
			const value = field.read(datum);
			if (value !== undefined) {
				rtn[key] = value;
			}
		}

		return rtn;
	}

	explode(root: Record<string, unknown>): InternalT['structure'] {
		const rtn = {};

		for (const [key, field] of Object.entries(this.fields)) {
			if (key in root) {
				field.write(rtn, root[key]);
			}
		}

		return rtn;
	}

	implodeStorage(datum: StorageT['structure']): Record<string, unknown> {
		const rtn = {};

		for (const field of Object.values(this.fields)) {
			const path = field.getStoragePath();
			const value = field.readStorage(datum);
			const isMount = this.getMountRelationship(field.getReference());

			if (value !== undefined && !isMount) {
				rtn[path] = value;
			}
		}

		return rtn;
	}

	explodeStorage(datum: Record<string, unknown>): StorageT['structure'] {
		const rtn = {};

		for (const field of Object.values(this.fields)) {
			const path = field.getStoragePath();

			if (path in datum) {
				field.writeStorage(rtn, datum[path]);
			}
		}

		return rtn;
	}

	fromDeflated(obj: StorageT['structure']): InternalT['structure'] {
		if (this.deflator) {
			return this.deflator.from.transform(obj);
		} else {
			return <unknown>obj;
		}
	}

	onCreate(obj: InternalT['structure']): InternalT['structure'] {
		runHooks(obj, this, 'onCreate');

		return obj;
	}

	onRead(obj: InternalT['structure']): InternalT['structure'] {
		runHooks(obj, this, 'onRead');

		return obj;
	}

	onUpdate(obj: InternalT['structure']): InternalT['structure'] {
		runHooks(obj, this, 'onUpdate');

		return obj;
	}

	onInflate(obj: InternalT['structure']): InternalT['structure'] {
		runHooks(obj, this, 'onInflate');

		return obj;
	}

	onDeflate(obj: InternalT['structure']): InternalT['structure'] {
		runHooks(obj, this, 'onDeflate');

		return obj;
	}
}
