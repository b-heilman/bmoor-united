import {DynamicObject, set} from '@bmoor/object';
import {pathToKeys, stripList} from '@bmoor/path';
import {
	FieldInterface,
	FieldNeed,
	FieldReference,
	RelationshipJSON,
	RelationshipReference,
	SchemaInterface,
	TypingReference,
} from '@bmoor/schema';

import type {EnvironmentContextInterface} from '../environment/context.interface.ts';
import {dictToGraphql, trackScalar, wrapMany} from '../methods.ts';
import {Model} from '../model.ts';
import {ModelField} from '../model/field.ts';

// TODO: I need to handle multiple dimensions and sub types

// graphql is an outside view, so models show their external fields, paths and types
function getVisibleFields(schema: SchemaInterface): FieldInterface[] {
	if (schema instanceof Model) {
		return schema.getExternalFields();
	} else {
		return schema.getFields();
	}
}

function getVisiblePath(field: FieldInterface): string {
	if (field instanceof ModelField) {
		return field.getExternalPath();
	} else {
		return field.getPath();
	}
}

function getVisibleType(field: FieldInterface): TypingReference {
	if (field instanceof ModelField) {
		return field.getExternalType();
	} else {
		return field.getType();
	}
}

export class BuilderGraphql {
	root: DynamicObject;
	env: EnvironmentContextInterface;
	schema?: SchemaInterface;
	scalars: Set<string>;

	// a document has many builders but declares each scalar once, so they can share the set
	constructor(env: EnvironmentContextInterface, scalars?: Set<string>) {
		this.root = {};
		this.env = env;
		this.scalars = scalars || new Set();
	}

	getGraphqlType(type: TypingReference): string {
		return trackScalar(
			this.scalars,
			this.env.getTyping().getType(type).alias.graphql,
		);
	}

	addField(field: FieldInterface) {
		const info = field.getInfo();

		// mounts get written out by their relationship
		if (!this.schema.getMountRelationship(field.getReference())) {
			const keys = pathToKeys(getVisiblePath(field));
			const last = keys.length - 1;

			let type = null;
			if (info.primary) {
				type = 'ID!';
			} else {
				if (info.isMany) {
					// tags[] and isMany are the same list, not a list of lists
					keys[last] = keys[last].replace(/\[\]$/, '');
				}

				type =
					wrapMany(this.getGraphqlType(getVisibleType(field)), info) +
					(info.need === FieldNeed.required ? '!' : '');
			}

			set(this.root, keys, type);
		}
	}

	// filters are fields of the other model
	addRelationship(
		schema: SchemaInterface,
		relationship: RelationshipJSON,
		filters: FieldReference[] = [],
	) {
		const mount = schema.getField(relationship.mount);

		// a relationship without a visible mount has nowhere to show up in the graph
		if (mount && getVisibleFields(schema).includes(mount)) {
			const service = this.env.getService(relationship.other);
			const model = service.getModel();

			// the join fields aren't args, the parent already decides what they are
			const attributes = filters
				.map((ref) => {
					const field = model.getField(ref);

					return `${ref}: ${wrapMany(this.getGraphqlType(getVisibleType(field)), field.getInfo())}`;
				})
				.concat(
					Object.entries(service.getSelectActionTypes() || {}).map(
						([action, type]) => `${action}: ${this.getGraphqlType(type)}`,
					),
				);

			let result = this.env.formatName(model.getReference());
			if (relationship.type === 'toMany') {
				result = '[' + result + ']';
			}

			const keys = pathToKeys(getVisiblePath(mount));
			const last = keys.length - 1;

			// toMany already made it a list
			keys[last] = stripList(keys[last]);

			// graphql doesn't allow empty parens
			if (attributes.length) {
				keys[last] += '(' + attributes.join(', ') + ')';
			}

			set(this.root, keys, result);
		}
	}

	// filters are by relationship
	addSchema(
		schema: SchemaInterface,
		filters: Record<RelationshipReference, FieldReference[]> = {},
	) {
		this.schema = schema;
		for (const field of getVisibleFields(schema)) {
			this.addField(field);
		}

		for (const relationship of schema.getRelationships()) {
			this.addRelationship(
				schema,
				relationship,
				filters[relationship.reference],
			);
		}
	}

	toJSON() {
		return this.root;
	}

	toString() {
		let name = '__replace__';
		if (this.schema) {
			name = this.schema.getReference();
		}

		return dictToGraphql(this.env, this.root, this.env.formatName(name));
	}
}
