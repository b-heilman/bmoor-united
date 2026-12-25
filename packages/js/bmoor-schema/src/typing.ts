import {create} from '@bmoor/error';

import type {
	TypingAlias,
	TypingInterface,
	TypingJSON,
	TypingReference,
} from './typing.interface.ts';

// the outside gets json, so an external type has to be one that already is
const jsonTypes: TypingReference[] = [
	'string',
	'number',
	'int',
	'float',
	'boolean',
	'object',
	'json',
];

function checkType(
	type: TypingReference,
	{alias: {external}}: TypingJSON<TypingAlias>,
): void {
	if (external && !jsonTypes.includes(external)) {
		throw create('external type is not a json type', {
			code: 'BM_SCHEMA_TYPE_EXTERNAL',
			context: {
				type,
				external,
				allowed: jsonTypes,
			},
		});
	}
}

function checkTypes(
	types: Record<TypingReference, TypingJSON<TypingAlias>>,
): void {
	for (const [type, info] of Object.entries(types)) {
		checkType(type, info);
	}
}

export class Typing<
	TypeT extends TypingAlias = TypingAlias,
> implements TypingInterface<TypeT> {
	index: Record<TypingReference, TypingJSON<TypeT>>;

	constructor(types: Record<TypingReference, TypingJSON<TypeT>> = {}) {
		checkTypes(types);

		this.index = types;
	}

	clear() {
		this.index = {};
	}

	define(types: Record<TypingReference, TypingJSON<TypeT>>) {
		checkTypes(types);

		this.index = {...this.index, ...types};
	}

	addType(type: TypingReference, info: TypingJSON<TypeT>) {
		checkType(type, info);

		this.index[type] = info;
	}

	getType(type: TypingReference): TypingJSON<TypeT> | null {
		if (type in this.index) {
			return this.index[type];
		} else {
			return null;
		}
	}

	addValidation(type: TypingReference, validation: string) {
		if (type in this.index) {
			const info = this.index[type];

			info.validations = (info.validations || []).concat(validation);
		}
	}

	removeValidation(type: TypingReference, validation: string) {
		if (type in this.index) {
			const info = this.index[type];

			info.validations = (info.validations || []).filter(
				(v) => v !== validation,
			);
		}
	}

	extend<ExtendedT extends TypeT>(
		types: Record<TypingReference, Omit<ExtendedT, keyof TypeT>>,
	): Typing<ExtendedT> {
		const def: Record<TypingReference, TypingJSON<ExtendedT>> = {};

		for (const [key, value] of Object.entries(this.index)) {
			def[key] = {
				alias: <ExtendedT>(<unknown>{...value.alias, ...types[key]}),
				validations: (value.validations || []).slice(0),
			};
		}

		return new Typing<ExtendedT>(def);
	}

	clone(): Typing<TypeT> {
		const def: Record<TypingReference, TypingJSON<TypeT>> = {};

		for (const [key, value] of Object.entries(this.index)) {
			// need to do a deep copy
			def[key] = {
				alias: {...value.alias},
				validations: (value.validations || []).slice(0),
			};
		}

		return new Typing<TypeT>(def);
	}
}

export const types = new Typing<TypingAlias>({
	string: {
		alias: {
			json: 'string',
			typescript: 'string',
			python: 'str',
		},
		validations: ['string'],
	},
	number: {
		alias: {
			json: 'number',
			typescript: 'number',
			python: 'float',
		},
		validations: ['number'],
	},
	int: {
		alias: {
			json: 'number',
			typescript: 'number',
			python: 'int',
		},
		validations: ['number', 'int'],
	},
	// numbers since the epoch
	timestamp_ms: {
		alias: {
			json: 'number',
			typescript: 'number',
			python: 'int',
			external: 'string',
		},
		validations: ['number', 'int'],
	},
	timestamp_s: {
		alias: {
			json: 'number',
			typescript: 'number',
			python: 'int',
			external: 'string',
		},
		validations: ['number', 'int'],
	},
	datetime: {
		alias: {
			json: 'string',
			typescript: 'Date',
			python: 'datetime',
			external: 'string',
		},
		validations: ['datetime'],
	},
	float: {
		alias: {
			json: 'number',
			typescript: 'number',
			python: 'float',
		},
		validations: ['number', 'float'],
	},
	boolean: {
		alias: {
			json: 'boolean',
			typescript: 'boolean',
			python: 'bool',
		},
		validations: ['bool'],
	},
	// POJO generic
	object: {
		alias: {
			json: 'object',
			typescript: 'object',
			python: 'dict',
		},
		validations: ['object'],
	},
	// any structured value, there are converters to go between this and a string
	json: {
		alias: {
			json: 'object',
			typescript: 'object',
			python: 'dict',
		},
		validations: [],
	},
	// Array is now an attribute
});
