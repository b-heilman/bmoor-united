import {FieldType} from '@bmoor/schema';

import type {ConvertFn, ConveterInterface} from './converter.interface.ts';
import {
	fromMs,
	textToTimestamp,
	timestampToText,
	toMs,
} from './timestamp.ts';

function changeUnit(from: FieldType, to: FieldType): ConvertFn {
	const fn: ConvertFn = (v) => {
		if (v === undefined || v === null) {
			return v;
		} else if (Array.isArray(v)) {
			return v.map(fn);
		} else {
			return fromMs(to, toMs(from, v));
		}
	};

	return fn;
}

export class Converter implements ConveterInterface {
	index: Record<FieldType, Record<FieldType, ConvertFn>>;

	constructor(
		converters: Record<FieldType, Record<FieldType, ConvertFn>> = {},
	) {
		this.index = converters;
	}

	clear() {
		this.index = {};
	}

	define(converters: Record<FieldType, Record<FieldType, ConvertFn>>) {
		this.index = {...this.index, ...converters};
	}

	addConverter(from: FieldType, to: FieldType, fn: ConvertFn): void {
		if (!(from in this.index)) {
			this.index[from] = {};
		}

		this.index[from][to] = fn;
	}

	getConverter(from: FieldType, to: FieldType): ConvertFn {
		const t = this.index[from];

		if (t) {
			return t[to];
		}

		return undefined;
	}
}

export const converter = new Converter({
	string: {
		json: (v: string) => {
			return JSON.parse(v);
		},
		timestamp_ms: (v: string) => textToTimestamp('timestamp_ms', v),
		timestamp_s: (v: string) => textToTimestamp('timestamp_s', v),
		datetime: (v: string) => textToTimestamp('datetime', v),
	},
	json: {
		string: (v: object) => {
			return JSON.stringify(v);
		},
	},
	timestamp_ms: {
		string: (v: number) => timestampToText('timestamp_ms', v),
		timestamp_s: changeUnit('timestamp_ms', 'timestamp_s'),
		datetime: changeUnit('timestamp_ms', 'datetime'),
	},
	timestamp_s: {
		string: (v: number) => timestampToText('timestamp_s', v),
		timestamp_ms: changeUnit('timestamp_s', 'timestamp_ms'),
		datetime: changeUnit('timestamp_s', 'datetime'),
	},
	datetime: {
		string: (v: Date) => timestampToText('datetime', v),
		timestamp_ms: changeUnit('datetime', 'timestamp_ms'),
		timestamp_s: changeUnit('datetime', 'timestamp_s'),
	},
});
