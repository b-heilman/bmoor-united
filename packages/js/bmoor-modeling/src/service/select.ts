import {create} from '@bmoor/error';
import {DynamicObject} from '@bmoor/object';
import {Path} from '@bmoor/path';

import type {ModelInterface} from '../model.interface.ts';
import type {ModelFieldInterface} from '../model/field.interface.ts';
import type {
	RequestField,
	RequestModel,
	RequestRead,
	RequestSelect,
	RequestWhereCondition,
	RequestWhereExpression,
} from '../request.interface.ts';
import type {
	ServiceSelectExpression,
	ServiceSelectType,
} from './select.interface.ts';

export function getStorageModel(model: ModelInterface): RequestModel {
	// a mount is read through its relationship, it's never stored
	const fields = model
		.getFields()
		.filter((field) => !model.getMountRelationship(field.getReference()));

	return {
		name: model.getReference(),
		fields: fields.map((field) => {
			const info = field.getInfo();
			const rtn: RequestField = {
				path: field.getStoragePath(),
			};

			if (info.storage || info.type) {
				rtn.type = info.storage || info.type;
			}

			// a converter gets the whole list, so what it returns isn't many anymore
			if (info.isMany && (!info.storage || info.storage === info.type)) {
				rtn.isMany = true;
			}

			return rtn;
		}),
	};
}

// a filter has one value, but a list path expects a list for each of its []
function wrapValue(path: string, value: unknown): unknown {
	let rtn = value;

	if (!Array.isArray(value)) {
		for (let i = 1, c = path.split('[]').length; i < c; i++) {
			rtn = [rtn];
		}
	}

	return rtn;
}

function unwrapValue(value: unknown, original: unknown): unknown {
	if (Array.isArray(value) && !Array.isArray(original)) {
		return value.flat(Infinity)[0];
	} else {
		return value;
	}
}

// run the value through the model's deflate so storage converters apply
function toStorageValue(
	model: ModelInterface,
	field: ModelFieldInterface,
	value: unknown,
): unknown {
	const datum = {};
	field.write(datum, wrapValue(field.getPath(), value));

	return unwrapValue(field.readStorage(model.deflate(datum)), value);
}

// ids are filters too, so they're converted like any other value
export function refWhere(
	model: ModelInterface,
	ref: DynamicObject,
): RequestWhereExpression {
	return {
		conditions: model.getPrimaryFields().map((field) => ({
			series: model.getReference(),
			path: field.getStoragePath(),
			operator: 'eq',
			value: toStorageValue(model, field, field.read(ref)),
		})),
	};
}

// one primary key is a simple in, a composite key needs each id matched as a group
export function idWhere(
	model: ModelInterface,
	ids: DynamicObject[],
): RequestWhereExpression {
	const fields = model.getPrimaryFields();

	if (fields.length === 1) {
		const field = fields[0];

		return {
			conditions: [
				{
					series: model.getReference(),
					path: field.getStoragePath(),
					operator: 'in',
					value: ids.map((id) =>
						toStorageValue(model, field, field.read(id)),
					),
				},
			],
		};
	} else {
		return {
			join: 'or',
			conditions: ids.map((id) =>
				Object.assign({join: 'and'}, refWhere(model, id)),
			),
		};
	}
}

function findField(
	model: ModelInterface,
	path: string,
	external: boolean,
): ModelFieldInterface {
	let fields = model.getFields();
	if (external) {
		fields = model.getExternalFields();
	}

	for (const field of fields) {
		let fieldPath = field.getPath();
		if (external) {
			fieldPath = field.getExternalPath();
		}

		if (fieldPath === path) {
			return field;
		}
	}

	throw create('unknown select path', {
		code: 'BM_MODELING_SELECT_PATH',
		context: {
			model: model.getReference(),
			path,
			external,
		},
	});
}

function buildWhere(
	model: ModelInterface,
	expression: ServiceSelectExpression,
): RequestWhereExpression {
	const rtn: RequestWhereExpression = {
		conditions: [],
	};

	if (expression.join) {
		rtn.join = expression.join;
	}

	for (const condition of expression.conditions) {
		if ('conditions' in condition) {
			rtn.conditions.push(buildWhere(model, condition));
		} else {
			const field = findField(model, condition.path, false);

			let value = null;
			if (condition.operator === 'in') {
				value = (<unknown[]>condition.value).map((v) =>
					toStorageValue(model, field, v),
				);
			} else {
				value = toStorageValue(model, field, condition.value);
			}

			rtn.conditions.push(<RequestWhereCondition>{
				series: model.getReference(),
				path: field.getStoragePath(),
				operator: condition.operator,
				value,
			});
		}
	}

	return rtn;
}

// params come in already imploded to storage paths, since deflating them runs service hooks
export function buildRead(
	model: ModelInterface,
	query: ServiceSelectType,
	storageParams: Record<string, unknown>,
): RequestRead {
	const conditions: RequestWhereCondition[] = Object.entries(
		storageParams,
	).map(([path, value]) => ({
		series: model.getReference(),
		path,
		operator: 'eq',
		value,
	}));

	// params and a where get and'ed together, alone either one is used as is
	let where: RequestWhereExpression = null;
	if (conditions.length && query.where) {
		conditions.push(buildWhere(model, query.where));
		where = {
			conditions,
		};
	} else if (query.where) {
		where = buildWhere(model, query.where);
	} else if (conditions.length) {
		where = {
			conditions,
		};
	}

	const select: RequestSelect = {
		models: [getStorageModel(model)],
	};

	if (query.sort) {
		select.sorts = query.sort.map((sort) => ({
			series: model.getReference(),
			path: findField(model, sort.path, false).getStoragePath(),
			ascending: sort.ascending,
		}));
	}

	if (query.offset) {
		select.offset = query.offset;
	}

	const rtn: RequestRead = {
		select,
	};

	if (where) {
		rtn.where = where;
	}

	return rtn;
}

export function fromExternalValue(
	model: ModelInterface,
	field: ModelFieldInterface,
	value: unknown,
): unknown {
	const datum = {};
	const path = field.getExternalPath();
	new Path(path).write(datum, wrapValue(path, value));

	return unwrapValue(field.read(model.fromInflated(datum)), value);
}

function fromExternalWhere(
	model: ModelInterface,
	expression: ServiceSelectExpression,
): ServiceSelectExpression {
	const rtn: ServiceSelectExpression = {
		conditions: [],
	};

	if (expression.join) {
		rtn.join = expression.join;
	}

	for (const condition of expression.conditions) {
		if ('conditions' in condition) {
			rtn.conditions.push(fromExternalWhere(model, condition));
		} else {
			const field = findField(model, condition.path, true);

			let value = null;
			if (condition.operator === 'in') {
				value = (<unknown[]>condition.value).map((v) =>
					fromExternalValue(model, field, v),
				);
			} else {
				value = fromExternalValue(model, field, condition.value);
			}

			rtn.conditions.push({
				path: field.getPath(),
				operator: condition.operator,
				value,
			});
		}
	}

	return rtn;
}

// external selects use external paths and values, this turns them into the model's own
export function fromExternalSelect(
	model: ModelInterface,
	query: ServiceSelectType,
): ServiceSelectType {
	const rtn: ServiceSelectType = {};

	if (query.params) {
		rtn.params = model.fromInflated(query.params);
	}

	if (query.where) {
		rtn.where = fromExternalWhere(model, query.where);
	}

	if (query.sort) {
		rtn.sort = query.sort.map((sort) => ({
			path: findField(model, sort.path, true).getPath(),
			ascending: sort.ascending,
		}));
	}

	if (query.offset) {
		rtn.offset = query.offset;
	}

	if (query.actions) {
		rtn.actions = query.actions;
	}

	return rtn;
}
