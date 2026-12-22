import {create} from '@bmoor/error';
import {toCamelCase} from '@bmoor/string';

import {
	DictionaryInterface,
	DictionaryJSON,
	DictionaryMethod,
	MethodReference,
} from './dictionary.interface.ts';
import type {
	FieldInterface,
	FieldReferenceJSON,
} from './field.interface.ts';
import type {RelationshipReference} from './relationship.interface.ts';
import type {
	SchemaInterface,
	SchemaJSON,
	SchemaReference,
	SchemaRelationship,
	SyntheticSchemaJSON,
} from './schema.interface.ts';
import {Schema} from './schema.ts';
import {SyntheticComputedField} from './synthetic/computed.ts';
import type {
	SyntheticComputedArgument,
	SyntheticComputedConstant,
} from './synthetic/field.interface.ts';
import {SyntheticField} from './synthetic/field.ts';
import type {TypingAlias, TypingInterface} from './typing.interface.ts';

export class Dictionary<
	TypingT extends TypingAlias = TypingAlias,
> implements DictionaryInterface<TypingT> {
	typing: TypingInterface<TypingT>;
	schemas: Record<SchemaReference, SchemaInterface>;
	methods: Record<MethodReference, DictionaryMethod>;

	constructor(
		typing: TypingInterface<TypingT>,
		schemas?: SchemaInterface[],
	) {
		this.typing = typing;
		this.schemas = {};
		this.methods = {};

		if (schemas) {
			for (const schema of schemas) {
				this.addSchema(schema);
			}
		}
	}

	getTyping(): TypingInterface<TypingT> {
		return this.typing;
	}

	getSchema(ref: SchemaReference): SchemaInterface {
		return this.schemas[ref];
	}

	getSchemas(): SchemaInterface[] {
		return Object.values(this.schemas);
	}

	addMethod(ref: MethodReference, fn: DictionaryMethod) {
		this.methods[ref] = fn;
	}

	getMethod(ref: MethodReference): DictionaryMethod {
		return this.methods[ref] || null;
	}

	// the field a copy points to as its source of truth, if it has one
	getTruth(field: FieldInterface): FieldInterface {
		const truth = field.getInfo().truth;

		let rtn = null;
		if (truth) {
			const schema = this.getSchema(truth.schema);

			if (schema) {
				rtn = schema.getField(truth.field);
			}

			if (!rtn) {
				throw create('field truth points to an unknown field', {
					code: 'BM_SCHEMA_UNKNOWN_TRUTH',
					context: {
						field: field.getReference(),
						schema: truth.schema,
						truth: truth.field,
					},
				});
			}
		}

		return rtn;
	}

	checkType(schema: SchemaInterface, field: FieldInterface) {
		if (!this.typing.getType(field.getType())) {
			throw create('field has an unknown type', {
				code: 'BM_SCHEMA_UNKNOWN_TYPE',
				context: {
					schema: schema.getReference(),
					field: field.getReference(),
					type: field.getType(),
				},
			});
		}
	}

	addSchema(schema: SchemaInterface) {
		const ref = schema.getReference();

		if (!ref) {
			throw create('Schemas in and evironment must have reference', {
				code: 'BMS_Knowledge_UNNAMED_SCHEMA',
			});
		}

		this.schemas[ref] = schema;

		// computed fields find their method here, so types and methods need to be added
		// first, and a truth has to point at a schema that's already here
		try {
			for (const field of schema.getFields()) {
				this.checkType(schema, field);

				if (field instanceof SyntheticComputedField) {
					field.connect(this);
				}

				this.getTruth(field);
			}
		} catch (ex) {
			delete this.schemas[ref];

			throw ex;
		}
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

	findField(
		loading: SchemaReference,
		local: Record<string, FieldInterface>,
		ref: FieldReferenceJSON,
	): FieldInterface {
		let rtn = null;

		if (ref.schema === loading) {
			rtn = local[ref.field] || null;
		} else {
			const schema = this.getSchema(ref.schema);

			if (schema) {
				rtn = schema.getField(ref.field) || null;
			}
		}

		if (!rtn) {
			throw create('synthetic field points to an unknown field', {
				code: 'BM_SCHEMA_UNKNOWN_SOURCE',
				context: {
					loading,
					schema: ref.schema,
					field: ref.field,
				},
			});
		}

		return rtn;
	}

	loadSyntheticSchema(json: SyntheticSchemaJSON): SchemaInterface {
		const local: Record<string, FieldInterface> = {};
		const structure: FieldInterface[] = [];

		// computed fields can use the other fields of this schema, so those get built first
		for (const fieldJSON of json.structure) {
			if ('source' in fieldJSON) {
				const field = new SyntheticField({
					ref: fieldJSON.ref,
					path: fieldJSON.path,
					extends: this.findField(json.reference, local, fieldJSON.source),
				});

				local[field.getReference()] = field;
			}
		}

		for (const fieldJSON of json.structure) {
			if ('source' in fieldJSON) {
				structure.push(local[fieldJSON.ref || fieldJSON.path]);
			} else {
				const field = new SyntheticComputedField({
					ref: fieldJSON.ref,
					path: fieldJSON.path,
					info: fieldJSON.info,
					arguments: fieldJSON.arguments.map(
						(arg): SyntheticComputedArgument => {
							// constants are never objects, so an object is a field reference
							if (typeof arg === 'object' && arg !== null) {
								return this.findField(json.reference, local, arg);
							} else {
								return <SyntheticComputedConstant>arg;
							}
						},
					),
					method: fieldJSON.method,
				});

				local[field.getReference()] = field;
				structure.push(field);
			}
		}

		return new Schema({
			reference: json.reference,
			structure,
		});
	}

	// builds a schema from its json and adds it, anything it points to needs to be here already
	loadSchema(json: SchemaJSON): SchemaInterface {
		let schema = null;

		if ('info' in json) {
			schema = new Schema(json);
		} else {
			schema = this.loadSyntheticSchema(json);
		}

		this.addSchema(schema);

		return schema;
	}

	// schemas come out of toJSON in the order they were added, so they load back in that order
	load(json: DictionaryJSON) {
		for (const schema of json.schemas) {
			this.loadSchema(schema);
		}
	}

	toJSON(): DictionaryJSON {
		return {
			schemas: Object.values(this.schemas).map((schema) =>
				schema.toJSON(),
			),
		};
	}
}
