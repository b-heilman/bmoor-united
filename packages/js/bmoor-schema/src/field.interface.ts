import {DynamicObject} from '@bmoor/object';
import type {PathArray, PathLeaf, PathObject} from '@bmoor/path';

import type {
	SchemaInterface,
	SchemaReference,
} from './schema.interface.ts';

export type FieldPath = string;
export type FieldType = string;
export type FieldReference = string;

export enum FieldNeed {
	required = 'required',
	nullable = 'nullable',
	optional = 'optional',
}

export interface FieldReferenceJSON {
	schema: SchemaReference;
	field: FieldReference;
}

export interface FieldBaseInfo {
	need?: FieldNeed;
	isMany?: boolean;
}

export interface FieldGeneralInfo extends FieldBaseInfo {
	primary?: boolean;
	computed?: boolean; // computed fields take no input, so they skip validation
	truth?: FieldReferenceJSON; // this is a copy, the field it points to is the source of truth
	type: FieldType;
}

export type FieldInfo = FieldGeneralInfo;

export interface FieldJSON {
	ref?: FieldReference;
	path: FieldPath;
	info: FieldInfo;
}

// eslint-disable-next-line
export interface FieldPathObject extends PathObject {}

// eslint-disable-next-line
export interface FieldPathArray extends PathArray {}

export interface FieldPathLeaf extends PathLeaf {
	fieldType: FieldType;
}

export type FieldPathLink =
	| FieldPathObject
	| FieldPathArray
	| FieldPathLeaf;

// eslint-disable-next-line  @typescript-eslint/no-explicit-any
export interface FieldInterface<T = any> {
	getReference(): FieldReference;
	getInfo(): FieldInfo;
	getPath(): string;
	getType(): string;
	setSchema(schema: SchemaInterface);
	getSchema(): SchemaInterface;
	getPathChain(): FieldPathLink[];

	read(root: DynamicObject<T>): T;
	write(root: DynamicObject<T>, v: T);

	toJSON(): object;
}
