import {DynamicObject} from '@bmoor/object';

import type {
	FieldInfo,
	FieldInterface,
	FieldReference,
} from './field.interface.ts';
import type {
	RelationshipJSON,
	RelationshipReference,
} from './relationship.interface.ts';
import type {SyntheticFieldJSON} from './synthetic/field.interface.ts';
import type {SyntheticField} from './synthetic/field.ts';

export type SchemaReference = string;

export type SchemaFieldSet = {ref: string; path: string}[];

export type SchemaStructure =
	| DynamicObject<string | string[]>
	| SchemaFieldSet;

export interface BaseSchemaSettings {
	reference?: SchemaReference;
	structure: SchemaStructure;
	info: Record<FieldReference, FieldInfo>;
	relationships?: RelationshipJSON[];
}

export interface BaseSchemaJSON extends BaseSchemaSettings {
	metadata?: boolean;
}

export interface SyntheticSchemaSettings {
	reference?: SchemaReference;
	structure: SyntheticField[];
}

export interface SyntheticSchemaJSON {
	reference?: SchemaReference;
	structure: SyntheticFieldJSON[];
}

export type SchemaSettings = BaseSchemaSettings | SyntheticSchemaSettings;

export type SchemaJSON = BaseSchemaJSON | SyntheticSchemaJSON;

// A relationship with its references resolved, built by the Dictionary
export interface SchemaRelationship {
	reference: RelationshipReference;
	type: 'toOne' | 'toMany'; // type of join
	mount: FieldInterface | null; // field the nested data is stored on, if any
	fields: FieldInterface[];
	other: SchemaInterface; // name of the other schema
	otherFields: FieldInterface[];
}

export interface SchemaInterface {
	getReference(): SchemaReference;
	getPrimaryFields(): FieldInterface[];
	getMountFields(): FieldInterface[];
	getFields(): FieldInterface[];
	getField(ref: FieldReference): FieldInterface;
	getRelationships(): RelationshipJSON[];
	getRelationship(ref: RelationshipReference): RelationshipJSON;
	getMountRelationship(ref: FieldReference): RelationshipJSON;

	implode(root: DynamicObject): DynamicObject;
	explode(root: DynamicObject): DynamicObject;

	toJSON(): SchemaJSON;
}
