import {create} from '@bmoor/error';
import {pathToKeys, stripList} from '@bmoor/path';
import type {FieldType} from '@bmoor/schema';

// a number in the model and in storage, a string on the outside.  The type says what
// the number counts

export function isTimestamp(type: FieldType): boolean {
	return type === 'timestamp_ms' || type === 'timestamp_s';
}

export function fromMs(type: FieldType, ms: number): number {
	if (type === 'timestamp_s') {
		return Math.floor(ms / 1000);
	} else {
		return ms;
	}
}

export function toMs(type: FieldType, value: number): number {
	if (type === 'timestamp_s') {
		return value * 1000;
	} else {
		return value;
	}
}

// somebody wrote a date by hand, without a time zone it's utc
export function readDate(text: string): number {
	const [, day, time, zone] =
		/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}[\d:.]*)(Z|[+-]\d{2}:?\d{2})?)?$/.exec(
			text,
		) || [];

	if (time) {
		return Date.parse(day + 'T' + time + (zone || 'Z'));
	} else if (day) {
		return Date.parse(day);
	} else {
		return NaN;
	}
}

function failDate(type: FieldType, value: unknown) {
	return create('is not a date', {
		code: 'BM_MODELING_DATE',
		status: 400,
		context: {
			type,
			value,
		},
	});
}

// converters get the whole list, so these take one too
export function timestampToText(type: FieldType, value: unknown): unknown {
	if (value === undefined || value === null) {
		return value;
	} else if (Array.isArray(value)) {
		return value.map((item) => timestampToText(type, item));
	} else {
		const date = new Date(toMs(type, Number(value)));

		if (Number.isNaN(date.getTime())) {
			throw failDate(type, value);
		} else {
			return date.toISOString();
		}
	}
}

export function textToTimestamp(type: FieldType, value: unknown): unknown {
	if (value === undefined || value === null) {
		return value;
	} else if (Array.isArray(value)) {
		return value.map((item) => textToTimestamp(type, item));
	} else {
		let ms = NaN;
		if (typeof value === 'string') {
			ms = readDate(value.trim());
		}

		if (Number.isNaN(ms)) {
			throw failDate(type, value);
		} else {
			return fromMs(type, ms);
		}
	}
}

// what a hook should write for right now
export function getNow(type: FieldType): number | string {
	const ms = Date.now();

	if (type === 'string') {
		return new Date(ms).toISOString();
	} else {
		return fromMs(type, ms);
	}
}

// a copy with one path converted, everything around it stays as it was
export function convertPath<T>(
	root: T,
	path: string,
	fn: (value: unknown) => unknown,
): T {
	function convert(value: unknown, keys: string[]): unknown {
		if (!keys.length) {
			return fn(value);
		} else if (Array.isArray(value)) {
			return value.map((item) => convert(item, keys));
		} else if (typeof value === 'object' && value !== null) {
			const name = stripList(keys[0]);

			if (name in value) {
				return Object.assign({}, value, {
					[name]: convert(value[name], keys.slice(1)),
				});
			} else {
				return value;
			}
		} else {
			return value;
		}
	}

	return <T>convert(root, pathToKeys(path));
}
