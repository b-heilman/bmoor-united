import {create} from '@bmoor/error';
import {DynamicObject} from '@bmoor/object';
import {pathToKeys, stripList} from '@bmoor/path';
import type {FieldInterface, RelationshipJSON} from '@bmoor/schema';

import type {ModelInterface} from '../model.interface.ts';
import type {ServiceInterface} from '../service.interface.ts';
import type {ServiceContextInterface} from './context.interface.ts';
import type {
	ServiceSelectJoin,
	ServiceSelectJoins,
	ServiceSelectType,
} from './select.interface.ts';
import {fromExternalSelect} from './select.ts';

// one place a mount gets filled in
interface Spot {
	position: number; // which record
	indexes: number[]; // one for each list passed through
	values: unknown[]; // what it joins on
}

// what a join looks for, the key is so they can be compared
interface Combo {
	key: string;
	values: unknown[];
}

type Attach = (targets: DynamicObject[]) => void;

// how many lists the field and the mount are both inside of
function countSharedLists(fieldPath: string, mountPath: string): number {
	const fieldLists = fieldPath.split('[]').slice(0, -1);
	const mountLists = mountPath.split('[]').slice(0, -1);

	let rtn = 0;
	while (
		rtn < fieldLists.length &&
		rtn < mountLists.length &&
		fieldLists[rtn] === mountLists[rtn]
	) {
		rtn++;
	}

	return rtn;
}

// a field in the same list as the mount reads as an array, so follow the indexes down to
// the mount's own item
export function readJoinValue(
	field: FieldInterface,
	mountPath: string,
	record: DynamicObject,
	indexes: number[],
): unknown {
	const shared = countSharedLists(field.getPath(), mountPath);

	let rtn = field.read(record);
	for (const index of indexes.slice(0, shared)) {
		if (rtn) {
			rtn = rtn[index];
		}
	}

	return rtn;
}

// a list of values joins on any of them, so there's one for every combination.  Without
// every value there are none, a null isn't related to anything
function buildCombos(values: unknown[]): Combo[] {
	const combos = values.reduce(
		(agg: unknown[][], value) => {
			const options = [value]
				.flat(Infinity)
				.filter((v) => v !== undefined && v !== null);

			return agg
				.map((combo) => options.map((v) => combo.concat([v])))
				.flat();
		},
		[[]],
	);

	return (<unknown[][]>combos).map((combo) => ({
		key: JSON.stringify(combo),
		values: combo,
	}));
}

// the indexes of every item the path goes through, just the one empty list without a []
function findIndexes(node: unknown, keys: string[]): number[][] {
	if (keys.length === 0) {
		return [[]];
	} else {
		const name = stripList(keys[0]);
		const depth = keys[0].split('[]').length - 1;

		if (depth) {
			let items: {value: unknown; indexes: number[]}[] = [
				{
					value: node && node[name],
					indexes: [],
				},
			];

			for (let i = 0; i < depth; i++) {
				items = items
					.map(({value, indexes}) =>
						(Array.isArray(value) ? value : []).map((v, pos) => ({
							value: v,
							indexes: indexes.concat(pos),
						})),
					)
					.flat();
			}

			return items
				.filter(({value}) => value)
				.map(({value, indexes}) =>
					findIndexes(value, keys.slice(1)).map((rest) =>
						indexes.concat(rest),
					),
				)
				.flat();
		} else {
			return findIndexes(node && node[name], keys.slice(1));
		}
	}
}

// Path.write works on whole lists, this goes to a single item
function writeMount(
	target: DynamicObject,
	path: string,
	indexes: number[],
	value: unknown,
): void {
	const keys = pathToKeys(path);
	const last = stripList(keys.pop());

	let node = target;
	let used = 0;
	for (const key of keys) {
		const name = stripList(key);

		if (!node[name]) {
			node[name] = {};
		}

		node = <DynamicObject>node[name];
		for (let i = 1, c = key.split('[]').length; i < c; i++) {
			node = <DynamicObject>node[indexes[used]];
			used++;
		}
	}

	node[last] = value;
}

function getMount(
	model: ModelInterface,
	ref: string,
	external: boolean,
): {relationship: RelationshipJSON; path: string; targetPath: string} {
	const relationship = model.getRelationship(ref);

	if (!relationship) {
		throw create('unknown relationship', {
			code: 'BM_MODELING_JOIN_RELATIONSHIP',
			context: {
				model: model.getReference(),
				relationship: ref,
			},
		});
	}

	let fields = model.getFields();
	if (external) {
		fields = model.getExternalFields();
	}

	for (const field of fields) {
		if (field.getReference() === relationship.mount) {
			let targetPath = field.getPath();
			if (external) {
				targetPath = field.getExternalPath();
			}

			return {
				relationship,
				path: field.getPath(),
				targetPath,
			};
		}
	}

	throw create('relationship has no mount to join on', {
		code: 'BM_MODELING_JOIN_MOUNT',
		context: {
			model: model.getReference(),
			relationship: ref,
			external,
		},
	});
}

function getOther(
	ctx: ServiceContextInterface,
	relationship: RelationshipJSON,
): ServiceInterface {
	const env = ctx.getEnv();

	let rtn = null;
	if (env) {
		rtn = env.getService(relationship.other);
	}

	if (rtn) {
		return rtn;
	} else {
		throw create('no service to join with', {
			code: 'BM_MODELING_JOIN_SERVICE',
			context: {
				relationship: relationship.reference,
				other: relationship.other,
			},
		});
	}
}

// the select for everything related to any of the lists of values, each has one value for
// every field of the relationship.  Null if there's nothing to look for
export function buildRelatedSelect(
	other: ModelInterface,
	relationship: RelationshipJSON,
	lists: unknown[][],
	join: Pick<ServiceSelectJoin, 'where' | 'sort'> = {},
): ServiceSelectType {
	const paths = relationship.otherFields.map((ref) =>
		other.getField(ref).getPath(),
	);
	const combos = new Map<string, unknown[]>();

	for (const list of lists) {
		for (const {key, values} of buildCombos(list)) {
			combos.set(key, values);
		}
	}

	const wanted = Array.from(combos.values());

	// an empty in isn't worth a read
	if (wanted.length === 0) {
		return null;
	} else {
		const rtn: ServiceSelectType = {};

		if (paths.length === 1) {
			rtn.where = {
				conditions: [
					{
						path: paths[0],
						operator: 'in',
						value: wanted.map((values) => values[0]),
					},
				],
			};
		} else {
			rtn.where = {
				join: 'or',
				conditions: wanted.map((values) => ({
					conditions: values.map((value, i) => ({
						path: paths[i],
						operator: 'eq',
						value,
					})),
				})),
			};
		}

		if (join.where) {
			rtn.where = {
				conditions: [rtn.where, join.where],
			};
		}

		if (join.sort) {
			rtn.sort = join.sort;
		}

		return rtn;
	}
}

// every place in the records the mount goes, and what each of them joins on
function findSpots(
	model: ModelInterface,
	relationship: RelationshipJSON,
	path: string,
	records: DynamicObject[],
): Spot[] {
	const parents = pathToKeys(path).slice(0, -1);
	const fields = relationship.fields.map((ref) => model.getField(ref));

	return records
		.map((record, position) =>
			findIndexes(record, parents).map((indexes) => ({
				position,
				indexes,
				values: fields.map((field) =>
					readJoinValue(field, path, record, indexes),
				),
			})),
		)
		.flat();
}

// which of the records each key goes to
function indexRecords(
	model: ModelInterface,
	refs: string[],
	records: DynamicObject[],
): Map<string, number[]> {
	const fields = refs.map((ref) => model.getField(ref));
	const rtn = new Map<string, number[]>();

	records.forEach((record, i) => {
		const combos = buildCombos(fields.map((field) => field.read(record)));

		for (const {key} of combos) {
			let list = rtn.get(key);

			if (!list) {
				list = [];
				rtn.set(key, list);
			}

			list.push(i);
		}
	});

	return rtn;
}

// one read for all of the lists, instead of one for each.  The matches are the positions of
// the records that go with each list
export async function selectRelated(
	ctx: ServiceContextInterface,
	other: ServiceInterface,
	relationship: RelationshipJSON,
	lists: unknown[][],
	join: Pick<ServiceSelectJoin, 'where' | 'sort'> = {},
): Promise<{records: DynamicObject[]; matches: number[][]}> {
	const model = other.getModel();
	const query = buildRelatedSelect(model, relationship, lists, join);

	let records: DynamicObject[] = [];
	if (query) {
		records = await other.select(ctx, query);
	}

	const index = indexRecords(model, relationship.otherFields, records);

	return {
		records,
		matches: lists.map((list) => {
			// two keys can find the same record, and I want to keep the order of the read
			const positions = new Set(
				buildCombos(list)
					.map(({key}) => index.get(key) || [])
					.flat(),
			);

			return Array.from(positions).sort((a, b) => a - b);
		}),
	};
}

// reads what's related through the other services, so their controllers and hooks still run
// and it doesn't matter where they store things.  The join values are read right away, since
// inflating can change them, and what comes back puts the results on the inflated versions
export async function loadJoins(
	ctx: ServiceContextInterface,
	model: ModelInterface,
	records: DynamicObject[],
	joins: ServiceSelectJoins,
	external: boolean,
): Promise<Attach> {
	const attachments = await Promise.all(
		Object.entries(joins || {}).map(
			async ([ref, join]): Promise<Attach> => {
				const {relationship, path, targetPath} = getMount(
					model,
					ref,
					external,
				);
				const other = getOther(ctx, relationship);
				const spots = findSpots(model, relationship, path, records);

				let narrowed: ServiceSelectType = join;
				if (external) {
					narrowed = fromExternalSelect(other.getModel(), join);
				}

				const {records: found, matches} = await selectRelated(
					ctx,
					other,
					relationship,
					spots.map((spot) => spot.values),
					narrowed,
				);
				const attach = await loadJoins(
					ctx,
					other.getModel(),
					found,
					join.joins,
					external,
				);

				let mounted = found;
				if (external) {
					mounted = found.map((record) => other.inflate(ctx, record));
				}

				attach(mounted);

				return (targets) => {
					spots.forEach(({position, indexes}, i) => {
						const related = matches[i].map((pos) => mounted[pos]);

						let value: unknown = related;
						if (relationship.type === 'toOne') {
							value = related[0] || null;
						}

						writeMount(targets[position], targetPath, indexes, value);
					});
				};
			},
		),
	);

	return (targets) => {
		for (const attach of attachments) {
			attach(targets);
		}
	};
}
