import {create} from '@bmoor/error';
import {Path, explode, pathToKeys, stripList} from '@bmoor/path';

import type {RequestField} from '../request.interface.ts';
import {fromMs, isTimestamp, readDate} from '../timestamp.ts';

export function isList(field: RequestField): boolean {
	return field.isMany || field.path.indexOf('[]') !== -1;
}

export function isStructured(field: RequestField): boolean {
	return field.type === 'json' || field.type === 'object';
}

function hasOwn(row: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(row, key);
}

function failType(field: RequestField, value: unknown) {
	return create('value does not fit its type', {
		code: 'BM_MODELING_VALUE_TYPE',
		context: {
			path: field.path,
			type: field.type,
			value,
		},
	});
}

// dates become a timestamp, in ms unless the type says otherwise
function toNumber(field: RequestField, value: unknown): number {
	let rtn = NaN;

	if (typeof value === 'number' || typeof value === 'bigint') {
		rtn = Number(value);
	} else if (value instanceof Date) {
		rtn = <number>fromMs(field.type, value.getTime());
	} else if (typeof value === 'string' && value.trim() !== '') {
		rtn = Number(value);

		if (Number.isNaN(rtn)) {
			rtn = <number>fromMs(field.type, readDate(value.trim()));
		}
	}

	// past a safe integer the digits change, that's no good for an id
	if (
		!Number.isFinite(rtn) ||
		(typeof value === 'bigint' && !Number.isSafeInteger(rtn)) ||
		((field.type === 'int' || isTimestamp(field.type)) &&
			!Number.isSafeInteger(rtn))
	) {
		throw failType(field, value);
	}

	return rtn;
}

function toDate(field: RequestField, value: unknown): Date {
	let rtn = new Date(NaN);

	if (value instanceof Date) {
		rtn = value;
	} else if (typeof value === 'number' || typeof value === 'bigint') {
		rtn = new Date(Number(value));
	} else if (typeof value === 'string') {
		rtn = new Date(readDate(value.trim()));
	}

	if (Number.isNaN(rtn.getTime())) {
		throw failType(field, value);
	} else {
		return rtn;
	}
}

function toBoolean(field: RequestField, value: unknown): boolean {
	const text = String(value).trim().toLowerCase();

	if (text === 'true' || text === '1') {
		return true;
	} else if (text === 'false' || text === '0') {
		return false;
	} else {
		throw failType(field, value);
	}
}

function toText(value: unknown): string {
	if (value instanceof Date) {
		return value.toISOString();
	} else if (typeof value === 'object') {
		return JSON.stringify(value);
	} else {
		return String(value);
	}
}

export function fitValue(field: RequestField, value: unknown): unknown {
	if (value === undefined || value === null) {
		return value;
	} else if (isList(field) && Array.isArray(value)) {
		return value.map((item) => fitValue(field, item));
	} else if (field.type === 'string') {
		return toText(value);
	} else if (value === '' && !isStructured(field)) {
		// some exports quote everything, even what's missing
		return null;
	} else if (field.type === 'boolean') {
		return toBoolean(field, value);
	} else if (field.type === 'datetime') {
		return toDate(field, value);
	} else if (
		['number', 'float', 'int'].includes(field.type) ||
		isTimestamp(field.type)
	) {
		return toNumber(field, value);
	} else {
		// structured values are fine as they are, and I don't know any other types
		return value;
	}
}

function isSame(a: unknown, b: unknown): boolean {
	if (Array.isArray(a) && Array.isArray(b)) {
		return (
			a.length === b.length &&
			a.every((value, dex) => isSame(value, b[dex]))
		);
	} else {
		return a === b;
	}
}

// nests the model's fields and gives them their type, everything else stays as it was
export function fitRow(row: object, fields: RequestField[]): object {
	for (const field of fields) {
		const path = field.path;
		// a plain key is already where it belongs
		const isFlat = hasOwn(row, path) && !/^\w+$/.test(path);

		let value = null;
		if (isFlat) {
			value = row[path];
			delete row[path];
		} else {
			value = new Path(path).read(<Record<string, unknown>>row);
		}

		const fitted = fitValue(field, value);

		if (isFlat || !isSame(value, fitted)) {
			explode({[path]: fitted}, <Record<string, unknown>>row);
		}
	}

	return row;
}

// a null is a value I want all of, otherwise it's the keys I want from an object
type PickTree = Map<string, PickTree>;

function buildPicks(fields: RequestField[]): PickTree {
	const rtn: PickTree = new Map();

	for (const field of fields) {
		const keys = pathToKeys(field.path).map(stripList);
		const last = keys.pop();

		let tree = rtn;
		for (const key of keys) {
			// something above it is wanted as a whole already
			if (tree && tree.get(key) !== null) {
				let next = tree.get(key);

				if (!next) {
					next = new Map();
					tree.set(key, next);
				}

				tree = next;
			} else {
				tree = null;
			}
		}

		if (tree) {
			tree.set(last, null);
		}
	}

	return rtn;
}

function pickValue(value: unknown, tree: PickTree): unknown {
	if (!tree || typeof value !== 'object' || value === null) {
		return value;
	} else if (Array.isArray(value)) {
		return value.map((item) => pickValue(item, tree));
	} else {
		const rtn = {};

		for (const [key, next] of tree) {
			if (hasOwn(value, key)) {
				rtn[key] = pickValue(value[key], next);
			}
		}

		return rtn;
	}
}

// copies of the rows with only the model's fields, nested or flat.  Storage can have more
// than that, like what's left of a field that was removed.  A hand built request might not
// say what it wants, then it's everything
export function pickRows<T extends object>(
	rows: T[],
	fields?: RequestField[],
): T[] {
	if (fields && fields.length) {
		const tree = buildPicks(fields);

		return rows.map((row) => {
			const rtn = pickValue(row, tree);

			for (const {path} of fields) {
				if (hasOwn(row, path)) {
					rtn[path] = row[path];
				}
			}

			return <T>rtn;
		});
	} else {
		return rows.slice(0);
	}
}
