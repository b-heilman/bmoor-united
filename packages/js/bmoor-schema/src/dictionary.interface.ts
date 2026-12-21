import type {FieldInterface} from './field.interface.ts';
import type {RelationshipReference} from './relationship.interface.ts';
import type {
	SchemaInterface,
	SchemaJSON,
	SchemaReference,
	SchemaRelationship,
} from './schema.interface.ts';
import type {TypingAlias, TypingInterface} from './typing.interface.ts';

export type MethodReference = string;

// eslint-disable-next-line  @typescript-eslint/no-explicit-any
export type DictionaryMethod = (...args: any[]) => unknown;

export interface DictionaryJSON {
	schemas: SchemaJSON[];
}

export interface DictionaryInterface<T extends TypingAlias = TypingAlias> {
	getTyping(): TypingInterface<T>;
	addSchema(schema: SchemaInterface);
	getSchema(ref: SchemaReference): SchemaInterface;
	getSchemas(): SchemaInterface[];
	addMethod(ref: MethodReference, fn: DictionaryMethod);
	getMethod(ref: MethodReference): DictionaryMethod;
	getTruth(field: FieldInterface): FieldInterface;
	loadSchema(json: SchemaJSON): SchemaInterface;
	load(json: DictionaryJSON);
	getRelationship(
		schema: SchemaReference,
		ref: RelationshipReference,
	): SchemaRelationship;
	formatName(ref: string): string;

	toJSON(): DictionaryJSON;
}
