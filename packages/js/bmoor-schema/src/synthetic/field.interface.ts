import {
	FieldInterface,
	FieldPath,
	FieldReference,
	FieldType,
} from '../field.interface.ts';
import type {SchemaReference} from '../schema.interface.ts';

// synthetic fields come in two kinds:
//   SyntheticField: mounts a field from a different schema on its own path
//   SyntheticComputedField: reads other fields and does a calculation, so it takes no input

export interface FieldReferenceJSON {
	schema: SchemaReference;
	field: FieldReference;
}

export interface SyntheticFieldSettings {
	ref?: FieldReference;
	path: FieldPath;
	extends: FieldInterface;
}

export interface SyntheticReferenceFieldJSON {
	ref?: FieldReference;
	path: FieldPath;
	source: FieldReferenceJSON;
}

export interface SyntheticComputedFieldInfo {
	type: FieldType;
	isMany?: boolean;
}

export interface SyntheticComputedFieldSettings {
	ref?: FieldReference;
	path: FieldPath;
	info: SyntheticComputedFieldInfo;
	arguments: FieldInterface[];
	// eslint-disable-next-line  @typescript-eslint/no-explicit-any
	fn: (...args: any[]) => unknown;
}

export interface SyntheticComputedFieldJSON {
	ref?: FieldReference;
	path: FieldPath;
	info: SyntheticComputedFieldInfo;
	arguments: FieldReferenceJSON[];
	fn: string; // TODO: for now this is fn.toString(), loading it back needs a better encoding
}

export type SyntheticFieldJSON =
	| SyntheticReferenceFieldJSON
	| SyntheticComputedFieldJSON;
