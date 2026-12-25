import type {
	HookRegister,
	ModelFieldInfo,
	ModelJSON,
} from '@bmoor/modeling';
import type {
	FieldReference,
	RelationshipJSON,
	SchemaJSON,
	SchemaReference,
	SchemaStructure,
} from '@bmoor/schema';

import {countLists, readStructure} from './structure.ts';

export interface FieldDraft {
	key: string; // stays the same when the field is renamed
	ref: FieldReference;
	path: string;
	info: ModelFieldInfo;
	external: string; // path in that structure, empty leaves it out
	storage: string;
	hook: HookRegister;
	isNew: boolean; // nothing is stored under its paths yet
}

export interface RelationshipDraft extends RelationshipJSON {
	key: string;
}

// a model while it's being edited.  Everything has a place in here before it's valid
export interface ModelDraft {
	reference: SchemaReference;
	fields: FieldDraft[];
	relationships: RelationshipDraft[];
	hasExternal: boolean;
	hasStorage: boolean;
	rest: Partial<ModelJSON>; // what the editor doesn't know about, so it isn't lost
	counter: number; // for keys
}

export interface DraftIssue {
	key: string; // of the field or relationship, null for the model itself
	message: string;
}

export type OtherStructure = 'external' | 'storage';

function indexPaths(
	structure: SchemaStructure,
): Record<FieldReference, string> {
	const rtn = {};

	if (structure) {
		for (const {ref, path} of readStructure(structure)) {
			rtn[ref] = path;
		}
	}

	return rtn;
}

export function toDraft(model: ModelJSON, isNew = false): ModelDraft {
	const {
		reference,
		structure,
		info,
		relationships,
		external,
		storage,
		hooks,
		...rest
	} = model;
	const externalPaths = indexPaths(external);
	const storagePaths = indexPaths(storage);
	let counter = 0;

	const fields = readStructure(structure).map(({ref, path}) => ({
		key: 'k' + counter++,
		ref,
		path,
		info: Object.assign({}, info[ref]),
		external: externalPaths[ref] || '',
		storage: storagePaths[ref] || '',
		hook: (hooks || {})[ref] || null,
		isNew,
	}));

	return {
		reference: reference || '',
		fields,
		relationships: (relationships || []).map((relationship) =>
			Object.assign({}, relationship, {
				key: 'k' + counter++,
			}),
		),
		hasExternal: !!external,
		hasStorage: !!storage,
		rest,
		counter,
	};
}

function toStructure(fields: FieldDraft[], target: OtherStructure) {
	return fields
		.filter((field) => field[target])
		.map((field) => ({
			path: field[target],
			ref: field.ref,
		}));
}

export function fromDraft(draft: ModelDraft): ModelJSON {
	const rtn: ModelJSON = Object.assign({}, draft.rest, {
		reference: draft.reference,
		info: {},
		structure: draft.fields.map(({path, ref}) => ({
			path,
			ref,
		})),
	});
	const hooks = {};

	for (const field of draft.fields) {
		rtn.info[field.ref] = field.info;

		if (field.hook) {
			hooks[field.ref] = field.hook;
		}
	}

	if (draft.hasExternal) {
		rtn.external = toStructure(draft.fields, 'external');
	}

	if (draft.hasStorage) {
		rtn.storage = toStructure(draft.fields, 'storage');
	}

	if (Object.keys(hooks).length) {
		rtn.hooks = hooks;
	}

	if (draft.relationships.length) {
		rtn.relationships = draft.relationships.map((relationship) => {
			const copy = Object.assign({}, relationship);

			delete copy.key;

			// no mount is not the same as an empty one
			if (!copy.mount) {
				delete copy.mount;
			}

			return copy;
		});
	}

	return rtn;
}

export function createDraft(reference = ''): ModelDraft {
	return toDraft(
		{
			reference,
			info: {
				id: {
					type: 'string',
					primary: true,
				},
			},
			structure: [
				{
					path: 'id',
					ref: 'id',
				},
			],
		},
		true,
	);
}

export function changeField(
	draft: ModelDraft,
	key: string,
	change: Partial<Omit<FieldDraft, 'key'>>,
): ModelDraft {
	return Object.assign({}, draft, {
		fields: draft.fields.map((field) => {
			if (field.key === key) {
				return Object.assign({}, field, change);
			} else {
				return field;
			}
		}),
	});
}

// an undefined value removes the setting
export function changeInfo(
	draft: ModelDraft,
	key: string,
	change: Partial<ModelFieldInfo>,
): ModelDraft {
	const rtn = Object.assign({}, draft);

	rtn.fields = draft.fields.map((field) => {
		if (field.key === key) {
			const info = Object.assign({}, field.info, change);

			for (const name of Object.keys(info)) {
				if (info[name] === undefined) {
					delete info[name];
				}
			}

			return Object.assign({}, field, {info});
		} else {
			return field;
		}
	});

	return rtn;
}

// what points at the field moves along.  The paths only do for a new one, otherwise the data
// that's already there would get lost
export function renameField(
	draft: ModelDraft,
	key: string,
	ref: FieldReference,
): ModelDraft {
	let rtn = draft;

	for (const field of draft.fields) {
		if (field.key === key) {
			const old = field.ref;
			const rename = (value: string) => {
				if (value === old) {
					return ref;
				} else {
					return value;
				}
			};
			// two fields can have the same name for a moment, then it's not clear whose it is
			const isShared = draft.fields.some(
				(other) => other.key !== key && other.ref === old,
			);

			const change: Partial<FieldDraft> = {ref};

			if (field.isNew) {
				change.path = rename(field.path);
				change.external = rename(field.external);
				change.storage = rename(field.storage);
			}

			rtn = changeField(draft, key, change);

			if (old && !isShared) {
				rtn.relationships = draft.relationships.map((relationship) => {
					const change: Partial<RelationshipDraft> = {
						fields: relationship.fields.map(rename),
						mount: rename(relationship.mount),
					};

					if (relationship.other === draft.reference) {
						change.otherFields = relationship.otherFields.map(rename);
					}

					return Object.assign({}, relationship, change);
				});
			}
		}
	}

	return rtn;
}

export function addField(draft: ModelDraft): ModelDraft {
	return Object.assign({}, draft, {
		fields: draft.fields.concat({
			key: 'k' + draft.counter,
			ref: '',
			path: '',
			info: {
				type: 'string',
			},
			external: '',
			storage: '',
			hook: null,
			isNew: true,
		}),
		counter: draft.counter + 1,
	});
}

export function removeField(draft: ModelDraft, key: string): ModelDraft {
	return Object.assign({}, draft, {
		fields: draft.fields.filter((field) => field.key !== key),
	});
}

// starts out the same as the model, a field without a path would be left out
export function toggleStructure(
	draft: ModelDraft,
	target: OtherStructure,
	isOn: boolean,
): ModelDraft {
	const flag = target === 'external' ? 'hasExternal' : 'hasStorage';

	return Object.assign({}, draft, {
		[flag]: isOn,
		fields: draft.fields.map((field) => {
			const info = Object.assign({}, field.info);

			// a different type only works with a path
			if (!isOn) {
				delete info[target];
			}

			return Object.assign({}, field, {
				[target]: isOn ? field.path : '',
				info,
			});
		}),
	});
}

export function addRelationship(draft: ModelDraft): ModelDraft {
	const relationship: RelationshipDraft = {
		key: 'k' + draft.counter,
		reference: '',
		type: 'toOne',
		fields: [''],
		other: '',
		otherFields: [''],
	};

	return Object.assign({}, draft, {
		relationships: draft.relationships.concat(relationship),
		counter: draft.counter + 1,
	});
}

export function changeRelationship(
	draft: ModelDraft,
	key: string,
	change: Partial<Omit<RelationshipDraft, 'key'>>,
): ModelDraft {
	return Object.assign({}, draft, {
		relationships: draft.relationships.map((relationship) => {
			if (relationship.key === key) {
				return Object.assign({}, relationship, change);
			} else {
				return relationship;
			}
		}),
	});
}

export function removeRelationship(
	draft: ModelDraft,
	key: string,
): ModelDraft {
	return Object.assign({}, draft, {
		relationships: draft.relationships.filter(
			(relationship) => relationship.key !== key,
		),
	});
}

// the fields of another model, or of this one as it is now
export function getFieldRefs(
	draft: ModelDraft,
	schemas: SchemaJSON[],
	ref: SchemaReference,
): FieldReference[] {
	if (ref === draft.reference) {
		return draft.fields.map((field) => field.ref).filter((ref) => ref);
	} else {
		for (const schema of schemas) {
			if (schema.reference === ref) {
				if ('info' in schema) {
					return readStructure(schema.structure).map(({ref}) => ref);
				} else {
					return schema.structure.map((field) => field.ref || field.path);
				}
			}
		}

		return null;
	}
}

function countValues(values: string[]): Map<string, number> {
	const rtn = new Map<string, number>();

	for (const value of values) {
		rtn.set(value, (rtn.get(value) || 0) + 1);
	}

	return rtn;
}

// what I can tell without the library, so you don't need to save to find out.  The real
// check is still a new Model
export function checkDraft(
	draft: ModelDraft,
	schemas: SchemaJSON[],
): DraftIssue[] {
	const rtn: DraftIssue[] = [];
	const refs = countValues(draft.fields.map((field) => field.ref));
	const paths = countValues(draft.fields.map((field) => field.path));

	function add(key: string, message: string) {
		rtn.push({
			key,
			message,
		});
	}

	if (!draft.reference) {
		add(null, 'the model needs a name');
	}

	if (!draft.fields.some((field) => field.info.primary)) {
		add(null, 'the model needs a primary field');
	}

	for (const field of draft.fields) {
		if (!field.ref) {
			add(field.key, 'the field needs a name');
		} else if (refs.get(field.ref) > 1) {
			add(field.key, 'another field has this name');
		}

		if (!field.path) {
			add(field.key, 'the field needs a path');
		} else if (paths.get(field.path) > 1) {
			add(field.key, 'another field has this path');
		}

		for (const target of <OtherStructure[]>['external', 'storage']) {
			if (field[target]) {
				if (countLists(field[target]) !== countLists(field.path)) {
					add(field.key, `the ${target} path needs the same lists`);
				}
			} else if (field.info[target]) {
				add(field.key, `the ${target} type needs a path`);
			}
		}
	}

	const names = countValues(
		draft.relationships.map((relationship) => relationship.reference),
	);
	for (const relationship of draft.relationships) {
		const {key, reference, fields, other, otherFields, mount} =
			relationship;

		if (!reference) {
			add(key, 'the relationship needs a name');
		} else if (names.get(reference) > 1) {
			add(key, 'another relationship has this name');
		}

		if (mount && !refs.has(mount)) {
			add(key, 'the mount is not a field');
		}

		if (!other) {
			add(key, 'the relationship needs another model');
		} else {
			const known = getFieldRefs(draft, schemas, other);

			if (
				!fields.length ||
				fields.some((ref) => !ref || !refs.has(ref)) ||
				otherFields.some((ref) => !ref)
			) {
				add(key, 'the relationship needs fields on both sides');
			} else if (
				known &&
				otherFields.some((ref) => !known.includes(ref))
			) {
				add(key, 'the other model does not have that field');
			}
		}
	}

	return rtn;
}
