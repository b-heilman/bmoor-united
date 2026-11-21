import {create} from '@bmoor/error';
import {toCamelCase} from '@bmoor/string';

import {
	DictionaryInterface,
	DictionaryJSON,
} from './dictionary.interface.ts';
import type {RelationshipReference} from './relationship.interface.ts';
import type {
	SchemaInterface,
	SchemaReference,
	SchemaRelationship,
} from './schema.interface.ts';
import type {TypingAlias, TypingInterface} from './typing.interface.ts';

export class Dictionary<
	TypingT extends TypingAlias = TypingAlias,
> implements DictionaryInterface<TypingT> {
	typing: TypingInterface<TypingT>;
	schemas: Record<SchemaReference, SchemaInterface>;

	constructor(
		typing: TypingInterface<TypingT>,
		schemas?: SchemaInterface[],
	) {
		this.typing = typing;
		this.schemas = {};

		if (schemas) {
			for (const schema of schemas) {
				this.addSchema(schema);
			}
		}
	}

	getTyping(): TypingInterface<TypingT> {
		return this.typing;
	}

	addSchema(schema: SchemaInterface) {
		const ref = schema.getReference();

		if (!ref) {
			throw create('Schemas in and evironment must have reference', {
				code: 'BMS_Knowledge_UNNAMED_SCHEMA',
			});
		}

		this.schemas[ref] = schema;
	}

	getSchema(ref: SchemaReference): SchemaInterface {
		return this.schemas[ref];
	}

	getSchemas(): SchemaInterface[] {
		return Object.values(this.schemas);
	}

	// turns the references in a relationship into the actual schemas and fields
	getRelationship(
		schemaRef: SchemaReference,
		ref: RelationshipReference,
	): SchemaRelationship {
		const schema = this.getSchema(schemaRef);

		let relationship = null;
		if (schema) {
			relationship = schema.getRelationship(ref);
		}

		if (relationship) {
			const other = this.getSchema(relationship.other);

			if (!other) {
				throw create('relationship points to an unknown schema', {
					code: 'BMS_DICTIONARY_UNKNOWN_SCHEMA',
					context: {
						schema: schemaRef,
						relationship: ref,
						other: relationship.other,
					},
				});
			}

			let mount = null;
			if (relationship.mount) {
				mount = schema.getField(relationship.mount);
			}

			return {
				reference: relationship.reference,
				type: relationship.type,
				mount,
				fields: relationship.fields.map((field) => schema.getField(field)),
				other,
				otherFields: relationship.otherFields.map((field) =>
					other.getField(field),
				),
			};
		} else {
			return null;
		}
	}

	formatName(ref: string): string {
		return toCamelCase(ref);
	}

	toJSON(): DictionaryJSON {
		return {
			schemas: Object.values(this.schemas).map((schema) =>
				schema.toJSON(),
			),
		};
	}
}
