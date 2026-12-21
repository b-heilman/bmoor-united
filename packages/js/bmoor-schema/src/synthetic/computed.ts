import {create} from '@bmoor/error';
import {DynamicObject} from '@bmoor/object';

import type {
	DictionaryInterface,
	DictionaryMethod,
} from '../dictionary.interface.ts';
import type {FieldInterface} from '../field.interface.ts';
import {Field} from '../field.ts';
import type {
	SyntheticComputedArgument,
	SyntheticComputedFieldJSON,
	SyntheticComputedFieldSettings,
} from './field.interface.ts';

function isField(arg: SyntheticComputedArgument): arg is FieldInterface {
	// constants are never objects, so anything that is must be a field
	return typeof arg === 'object' && arg !== null;
}

// the computed kind, field arguments are read off the same object, so they
// are usually the other fields of the synthetic schema; anything else is a constant
export class SyntheticComputedField<T = unknown> extends Field<T> {
	settings: SyntheticComputedFieldSettings;
	fn: DictionaryMethod;

	constructor(settings: SyntheticComputedFieldSettings) {
		super({
			ref: settings.ref,
			path: settings.path,
			info: Object.assign({}, settings.info, {
				computed: true,
			}),
		});

		this.settings = settings;
		this.fn = null;
	}

	// the dictionary calls this when the schema gets added to it
	connect(env: DictionaryInterface) {
		const fn = env.getMethod(this.settings.method);

		if (!fn) {
			throw create('computed field has an unknown method', {
				code: 'BM_SCHEMA_UNKNOWN_METHOD',
				context: {
					field: this.getReference(),
					method: this.settings.method,
				},
			});
		} else if (fn.length !== this.settings.arguments.length) {
			// fn.length doesn't count defaulted or rest params, so those need to line up exactly
			throw create('computed field arguments do not match its method', {
				code: 'BM_SCHEMA_METHOD_ARGUMENTS',
				context: {
					field: this.getReference(),
					method: this.settings.method,
					expected: fn.length,
					received: this.settings.arguments.length,
				},
			});
		} else {
			this.fn = fn;
		}
	}

	read(root: DynamicObject<T>): T {
		if (!this.fn) {
			throw create('computed field is not connected', {
				code: 'BM_SCHEMA_NOT_CONNECTED',
				context: {
					field: this.getReference(),
					method: this.settings.method,
				},
			});
		} else {
			const args = this.settings.arguments.map((arg) => {
				if (isField(arg)) {
					return arg.read(root);
				} else {
					return arg;
				}
			});

			return <T>this.fn(...args);
		}
	}

	// computed fields don't take input, so there's nothing to write
	write(): void {
		return;
	}

	toJSON(): SyntheticComputedFieldJSON {
		return {
			ref: this.getReference(),
			path: this.getPath(),
			info: this.settings.info,
			arguments: this.settings.arguments.map((arg) => {
				if (isField(arg)) {
					return {
						schema: arg.getSchema().getReference(),
						field: arg.getReference(),
					};
				} else {
					return arg;
				}
			}),
			method: this.settings.method,
		};
	}
}
