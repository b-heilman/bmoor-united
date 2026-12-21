import {DynamicObject} from '@bmoor/object';

import {Field} from '../field.ts';
import type {
	SyntheticComputedFieldJSON,
	SyntheticComputedFieldSettings,
} from './field.interface.ts';

// the computed kind, the arguments are read off the same object, so they
// are usually the other fields of the synthetic schema
export class SyntheticComputedField<T = unknown> extends Field<T> {
	settings: SyntheticComputedFieldSettings;

	constructor(settings: SyntheticComputedFieldSettings) {
		super({
			ref: settings.ref,
			path: settings.path,
			info: Object.assign({}, settings.info, {
				computed: true,
			}),
		});

		this.settings = settings;
	}

	read(root: DynamicObject<T>): T {
		const args = this.settings.arguments.map((field) => field.read(root));

		return <T>this.settings.fn(...args);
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
			arguments: this.settings.arguments.map((field) => ({
				schema: field.getSchema().getReference(),
				field: field.getReference(),
			})),
			fn: this.settings.fn.toString(),
		};
	}
}
