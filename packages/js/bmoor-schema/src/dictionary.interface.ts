import type {RelationshipReference} from './relationship.interface.ts';
import type {
	SchemaInterface,
	SchemaJSON,
	SchemaReference,
	SchemaRelationship,
} from './schema.interface.ts';
import type {TypingAlias, TypingInterface} from './typing.interface.ts';

export interface DictionaryJSON {
	schemas: SchemaJSON[];
}

export interface DictionaryInterface<T extends TypingAlias = TypingAlias> {
	getTyping(): TypingInterface<T>;
	addSchema(schema: SchemaInterface);
	getSchema(ref: SchemaReference): SchemaInterface;
	getSchemas(): SchemaInterface[];
	getRelationship(
		schema: SchemaReference,
		ref: RelationshipReference,
	): SchemaRelationship;
	formatName(ref: string): string;

	toJSON(): DictionaryJSON;
}
