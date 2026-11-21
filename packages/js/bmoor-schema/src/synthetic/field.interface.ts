import {
	FieldInterface,
	FieldPath,
	FieldReference,
} from '../field.interface.ts';
import type {SchemaReference} from '../schema.interface.ts';

export interface SyntheticFieldSettings {
	ref?: FieldReference;
	path: FieldPath;
	extends: FieldInterface;
}

export interface SyntheticFieldJSON {
	ref?: FieldReference;
	path: FieldPath;
	source: {
		schema: SchemaReference;
		field: FieldReference;
	};
}
