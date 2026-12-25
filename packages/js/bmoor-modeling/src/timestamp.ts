import {create} from '@bmoor/error';
import type {FieldType} from '@bmoor/schema';

// all of these are a moment in time, the type says how it's kept: a number since the epoch
// or a date

export function isTimestamp(type: FieldType): boolean {
	return type === 'timestamp_ms' || type === 'timestamp_s';
}

export function fromMs(type: FieldType, ms: number): number | Date {
	if (type === 'timestamp_s') {
		return Math.floor(ms / 1000);
	} else if (type === 'datetime') {
		return new Date(ms);
	} else {
		return ms;
	}
}

export function toMs(type: FieldType, value: unknown): number {
	if (value instanceof Date) {
		return value.getTime();
	} else if (type === 'timestamp_s') {
		return Number(value) * 1000;
	} else {
		return Number(value);
	}
}

// written by hand or by a database, without a time zone it's utc
export function readDate(text: string): number {
	const [, day, time, zone] =
		/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}[\d:.]*)(Z|[+-]\d{2}(?::?\d{2})?)?)?$/.exec(
			text,
		) || [];

	if (time) {
		let offset = zone || 'Z';
		// postgres leaves off the minutes: +00
		if (/^[+-]\d{2}$/.test(offset)) {
			offset += ':00';
		}

		return Date.parse(day + 'T' + time + offset);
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
		const date = new Date(toMs(type, value));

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
export function getNow(type: FieldType): number | string | Date {
	const ms = Date.now();

	if (type === 'string') {
		return new Date(ms).toISOString();
	} else {
		return fromMs(type, ms);
	}
}
