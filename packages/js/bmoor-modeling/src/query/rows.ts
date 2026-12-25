import {create} from '@bmoor/error';
import {Path} from '@bmoor/path';

import type {
	RequestField,
	RequestRead,
	RequestSelect,
	RequestSort,
	RequestWhereExpression,
} from '../request.interface.ts';
import type {RowMatcher} from './rows.interface.ts';
import {isList, pickRows} from './values.ts';

// for adapters that can't query on their own.  A row is one model's datum, so series is
// ignored in here

// dates compare by their timestamp, and nothing useful compares to NaN
function toComparable(value: unknown): unknown {
	let rtn = value;

	if (value instanceof Date) {
		rtn = value.getTime();
	}

	if (rtn === undefined || Number.isNaN(rtn)) {
		rtn = null;
	}

	return rtn;
}

// null comes first, then I group by type so mixed columns still have a stable order
function compareValues(a: unknown, b: unknown): number {
	if (a === b) {
		return 0;
	} else if (a === null) {
		return -1;
	} else if (b === null) {
		return 1;
	} else if (typeof a !== typeof b) {
		return compareValues(typeof a, typeof b);
	} else if (a < b) {
		return -1;
	} else if (a > b) {
		return 1;
	} else {
		return 0;
	}
}

// rows can be nested ({a: {b: 1}}) or flat by storage path ({'a.b': 1}).  It always
// returns a list, because a list path (a[].b) has many values
function buildReader(
	path: string,
	isMany?: boolean,
): (row: object) => unknown[] {
	const reader = new Path(path);
	const isListed = isMany || path.indexOf('[]') !== -1;

	return function (row: object): unknown[] {
		let value = null;
		if (Object.prototype.hasOwnProperty.call(row, path)) {
			value = row[path];
		} else {
			value = reader.read(<Record<string, unknown>>row);
		}

		if (isListed && Array.isArray(value)) {
			return value.flat(Infinity).map(toComparable);
		} else {
			return [toComparable(value)];
		}
	};
}

function buildCompare(
	operator: string,
	expected: unknown,
): (value: unknown) => boolean {
	const target = toComparable(expected);

	// a missing value is a mistake in the query, don't let it match the rows with a null
	if (expected === undefined) {
		return () => false;
	} else if (operator === 'eq') {
		return (value) => value === target;
	} else {
		// like sql, null isn't more or less than anything, and types don't mix
		const canCompare = (value: unknown) =>
			value !== null && target !== null && typeof value === typeof target;

		if (operator === 'lt') {
			return (value) =>
				canCompare(value) && compareValues(value, target) < 0;
		} else if (operator === 'lte') {
			return (value) =>
				canCompare(value) && compareValues(value, target) <= 0;
		} else if (operator === 'gt') {
			return (value) =>
				canCompare(value) && compareValues(value, target) > 0;
		} else if (operator === 'gte') {
			return (value) =>
				canCompare(value) && compareValues(value, target) >= 0;
		} else {
			throw create('unknown where operator', {
				code: 'BM_MODELING_ROWS_OPERATOR',
				context: {
					operator,
				},
			});
		}
	}
}

function buildIn(
	path: string,
	expected: unknown,
): (value: unknown) => boolean {
	if (Array.isArray(expected)) {
		const targets = new Set(
			expected.filter((v) => v !== undefined).map(toComparable),
		);

		return (value) => targets.has(value);
	} else {
		throw create('in expects an array', {
			code: 'BM_MODELING_ROWS_IN',
			context: {
				path,
			},
		});
	}
}

// builds once so the paths aren't parsed again for every row.  No where matches everything,
// but an empty or matches nothing: deleting an empty list of ids can come in as one
export function buildMatcher(
	where?: RequestWhereExpression,
	fields: RequestField[] = [],
): RowMatcher {
	if (where) {
		const lists = fields.filter(isList).map((field) => field.path);
		const matchers = where.conditions.map((condition): RowMatcher => {
			if ('conditions' in condition) {
				return buildMatcher(condition, fields);
			} else {
				const read = buildReader(
					condition.path,
					lists.includes(condition.path),
				);

				let compare = null;
				if (condition.operator === 'in') {
					compare = buildIn(condition.path, condition.value);
				} else {
					compare = buildCompare(condition.operator, condition.value);
				}

				// a list matches if any of its items do
				return (row) => read(row).some(compare);
			}
		});

		if (where.join === 'or') {
			return (row) => matchers.some((matcher) => matcher(row));
		} else {
			return (row) => matchers.every((matcher) => matcher(row));
		}
	} else {
		return () => true;
	}
}

// returns a new list.  Nulls are first when ascending, last when descending
export function sortRows<T extends object>(
	rows: T[],
	sorts?: RequestSort[],
): T[] {
	if (sorts && sorts.length) {
		const readers = sorts.map((sort) => buildReader(sort.path));

		// read the values up front, a sort looks at each row many times
		const entries = rows.map((row) => ({
			row,
			// a list sorts by its first item
			values: readers.map((read) => toComparable(read(row)[0])),
		}));

		entries.sort((a, b) => {
			let rtn = 0;

			for (let i = 0, c = sorts.length; i < c && rtn === 0; i++) {
				rtn = compareValues(a.values[i], b.values[i]);

				if (!sorts[i].ascending) {
					rtn = -rtn;
				}
			}

			return rtn;
		});

		return entries.map((entry) => entry.row);
	} else {
		return rows.slice(0);
	}
}

export function readOffset(offset: RequestSelect['offset']): {
	start: number;
	limit: number;
} {
	const start = Number(offset.start || 0);
	const limit = offset.limit;

	if (
		!Number.isInteger(start) ||
		!Number.isInteger(limit) ||
		start < 0 ||
		limit < 0
	) {
		throw create('invalid offset', {
			code: 'BM_MODELING_ROWS_OFFSET',
			context: {
				offset,
			},
		});
	}

	return {
		start,
		limit,
	};
}

export function offsetRows<T extends object>(
	rows: T[],
	offset?: RequestSelect['offset'],
): T[] {
	if (offset) {
		const {start, limit} = readOffset(offset);

		return rows.slice(start, start + limit);
	} else {
		return rows.slice(0);
	}
}

// everything a read asks for, against rows already in memory
export function selectRows<T extends object>(
	rows: T[],
	request: RequestRead,
): T[] {
	const select = request.select;

	// services join through each other, so this only comes from a hand built request
	if (select.models.length > 1) {
		throw create('can not join rows', {
			code: 'BM_MODELING_ROWS_JOIN',
			context: {
				models: select.models.map((model) => model.name),
			},
		});
	}

	const fields = select.models[0].fields;
	const matched = rows.filter(buildMatcher(request.where, fields));

	return pickRows(
		offsetRows(sortRows(matched, select.sorts), select.offset),
		fields,
	);
}
