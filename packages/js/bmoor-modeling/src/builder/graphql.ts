import {DynamicObject, set} from '@bmoor/object';
import {
	FieldInterface,
	FieldNeed,
	RelationshipJSON,
	SchemaInterface,
	TypingReference,
} from '@bmoor/schema';

import type {EnvironmentContextInterface} from '../environment/context.interface.ts';
import {dictToGraphql} from '../methods.ts';

// TODO: I need to handle multiple dimensions and sub types

export class BuilderGraphql {
	root: DynamicObject;
	env: EnvironmentContextInterface;
	schema?: SchemaInterface;

	constructor(env: EnvironmentContextInterface) {
		this.root = {};
		this.env = env;
	}

	getGraphqlType(type: TypingReference): string {
		return this.env.getTyping().getType(type).alias.graphql;
	}

	addField(field: FieldInterface) {
		const info = field.getInfo();

		// mounts get written out by their relationship
		if (!this.schema.getMountRelationship(field.getReference())) {
			let type = null;
			if (info.primary) {
				type = 'ID!';
			} else {
				type =
					this.getGraphqlType(info.type) +
					(info.need === FieldNeed.required ? '!' : '');
			}

			set(this.root, field.getPath(), type);
		}
	}

	addRelationship(
		schema: SchemaInterface,
		relationship: RelationshipJSON,
	) {
		// a relationship without a mount has nowhere to show up in the graph
		if (relationship.mount) {
			const service = this.env.getService(relationship.other);
			const model = service.getModel();

			const attrs = relationship.otherFields
				.map((attr) => {
					// TODO: I need to handle filters...
					const otherField = model.getField(attr);

					return `${otherField.getReference()}: ${this.getGraphqlType(otherField.getInfo().type)}`;
				})
				.concat(
					Object.entries(service.getSelectActionTypes() || {}).map(
						([action, type]) => {
							return `${action}: ${this.getGraphqlType(type)}`;
						},
					),
				);

			const attributes = attrs.join(', ');

			let result = this.env.formatName(model.getReference());
			if (relationship.type === 'toMany') {
				result = '[' + result + ']';
			}

			set(
				this.root,
				schema.getField(relationship.mount).getPath() +
					'(' +
					attributes +
					')',
				result,
			);
		}
	}

	addSchema(schema: SchemaInterface) {
		this.schema = schema;
		for (const field of schema.getFields()) {
			this.addField(field);
		}

		for (const relationship of schema.getRelationships()) {
			this.addRelationship(schema, relationship);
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
