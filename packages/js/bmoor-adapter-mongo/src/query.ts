import {create} from '@bmoor/error';
import {fitValue, isList} from '@bmoor/modeling';
import type {
	RequestField,
	RequestParameters,
	RequestWhereExpression,
} from '@bmoor/modeling';
import {Path, explode, pathToKeys, stripList} from '@bmoor/path';

import type {MongoFilter} from './query.interface.ts';

const operators = {
	eq: '$eq',
	lt: '$lt',
	lte: '$lte',
	gt: '$gt',
	gte: '$gte',
};

// mongo looks inside of lists on its own: tags[].name => tags.name
export function toMongoPath(path: string): string {
	return pathToKeys(path).map(stripList).join('.');
}

function matchNothing(): MongoFilter {
	return {
		$nor: [{}],
	};
}

// items are compared one by one, but mongo would also compare the whole list
function isWholeList(field: RequestField, value: unknown): boolean {
	return isList(field) && Array.isArray(value);
}

function buildIn(field: RequestField, value: unknown): MongoFilter {
	if (Array.isArray(value)) {
		return {
			[toMongoPath(field.path)]: {
				$in: value
					.filter((v) => v !== undefined && !isWholeList(field, v))
					.map((v) => fitValue(field, v)),
			},
		};
	} else {
		throw create('in expects an array', {
			code: 'BM_ADAPTER_MONGO_IN',
			context: {
				path: field.path,
			},
		});
	}
}

function buildCompare(
	field: RequestField,
	operator: string,
	value: unknown,
): MongoFilter {
	if (!operators[operator]) {
		throw create('unknown where operator', {
			code: 'BM_ADAPTER_MONGO_OPERATOR',
			context: {
				path: field.path,
				operator,
			},
		});
	}

	// undefined is a mistake in the query, and mongo thinks null <= null
	if (
		value === undefined ||
		(value === null && operator !== 'eq') ||
		isWholeList(field, value)
	) {
		return matchNothing();
	} else {
		// always with an operator, so a value can't bring its own
		return {
			[toMongoPath(field.path)]: {
				[operators[operator]]: fitValue(field, value),
			},
		};
	}
}

// matches the same rows as buildMatcher in @bmoor/modeling does
export function buildFilter(
	where?: RequestWhereExpression,
	fields: RequestField[] = [],
): MongoFilter {
	if (where) {
		const index = new Map(fields.map((field) => [field.path, field]));
		const filters = where.conditions.map((condition) => {
			if ('conditions' in condition) {
				return buildFilter(condition, fields);
			} else {
				const field = index.get(condition.path) || {
					path: condition.path,
				};

				if (condition.operator === 'in') {
					return buildIn(field, condition.value);
				} else {
					return buildCompare(field, condition.operator, condition.value);
				}
			}
		});

		// mongo doesn't take empty lists here
		if (filters.length === 0) {
			if (where.join === 'or') {
				return matchNothing();
			} else {
				return {};
			}
		} else if (filters.length === 1) {
			return filters[0];
		} else if (where.join === 'or') {
			return {
				$or: filters,
			};
		} else {
			return {
				$and: filters,
			};
		}
	} else {
		return {};
	}
}

// a list path can't be set item by item, so the whole list gets replaced
export function buildChanges(
	delta: RequestParameters,
	fields: RequestField[],
): Record<string, unknown> {
	const rtn = {};
	const lists = {};
	const roots = new Set<string>();

	for (const field of fields) {
		const path = field.path;
		const value = fitValue(field, delta[path]);

		if (value !== undefined) {
			const pos = path.indexOf('[]');

			if (pos === -1) {
				rtn[toMongoPath(path)] = value;
			} else {
				roots.add(path.substring(0, pos));
				explode({[path]: value}, lists);
			}
		}
	}

	for (const root of roots) {
		// a null doesn't write any items
		rtn[toMongoPath(root)] = new Path(root).read(lists) || null;
	}

	return rtn;
}

// only what the model has.  Mongo doesn't want a path and its parent, the parent is enough
export function buildProjection(
	fields: RequestField[],
): Record<string, 0 | 1> {
	const paths = fields.map((field) => toMongoPath(field.path));
	const rtn: Record<string, 0 | 1> = {};

	for (const path of paths) {
		if (!paths.some((other) => path.startsWith(other + '.'))) {
			rtn[path] = 1;
		}
	}

	if (!paths.some((path) => path === '_id' || path.startsWith('_id.'))) {
		rtn._id = 0;
	}

	return rtn;
}
