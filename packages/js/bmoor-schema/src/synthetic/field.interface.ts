import type {MethodReference} from '../dictionary.interface.ts';
import {
	FieldInterface,
	FieldPath,
	FieldReference,
	FieldReferenceJSON,
	FieldType,
} from '../field.interface.ts';

// synthetic fields come in two kinds:
//   SyntheticField: mounts a field from a different schema on its own path
//   SyntheticComputedField: reads other fields and does a calculation, so it takes no input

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

// constants are never objects, so in json an object is always a field reference
export type SyntheticComputedConstant = string | number | boolean | null;

export type SyntheticComputedArgument =
	| FieldInterface
	| SyntheticComputedConstant;

export type SyntheticComputedArgumentJSON =
	| FieldReferenceJSON
	| SyntheticComputedConstant;

export interface SyntheticComputedFieldInfo {
	type: FieldType;
	isMany?: boolean;
}

export interface SyntheticComputedFieldSettings {
	ref?: FieldReference;
	path: FieldPath;
	info: SyntheticComputedFieldInfo;
	arguments: SyntheticComputedArgument[];
	method: MethodReference; // looked up with the dictionary's addMethod
}

export interface SyntheticComputedFieldJSON {
	ref?: FieldReference;
	path: FieldPath;
	info: SyntheticComputedFieldInfo;
	arguments: SyntheticComputedArgumentJSON[];
	method: MethodReference;
}

export type SyntheticFieldJSON =
	| SyntheticReferenceFieldJSON
	| SyntheticComputedFieldJSON;
