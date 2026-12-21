import {
	BuilderGraphql,
	EnvironmentContextInterface,
	ServiceInterface,
	dictToGraphql,
} from '@bmoor/modeling';

import type {
	GraphqlGenericType,
	GraphqlJSON,
	GraphqlSchemaResolvers,
	GraphqlSchemaSynthetics,
} from './graphql.interface.ts';

function createSchemaResolver(
	nexus: EnvironmentContextInterface,
	service: ServiceInterface,
): GraphqlSchemaSynthetics {
	const model = service.getModel();

	return model.getRelationships().reduce(
		(agg, relationship) => {
			// only mounted relationships can be resolved, otherwise there's nowhere to put it
			if (relationship.mount) {
				const other = nexus.getService(relationship.other);
				const otherModel = other.getModel();

				// TODO: I need to test this, I don't think it's right way to plug in, need to test
				//   with a '.' in the path.
				agg[model.getField(relationship.mount).getPath()] = async (
					src: GraphqlGenericType,
					actions: GraphqlGenericType,
				) => {
					// This is the code that runs to process joins
					const params = relationship.otherFields.reduce(
						(mappedArgs, targetRef, i) => {
							const srcField = model.getField(relationship.fields[i]);
							const targetField = otherModel.getField(targetRef);

							targetField.write(mappedArgs, srcField.read(src));

							return mappedArgs;
						},
						{},
					);

					// TODO: need to generate a security context here based on
					//   what is passed
					const callCtx = {
						hasPermission() {
							return true;
						},
						async hasClaim() {
							return true;
						},
						hasFlag() {
							return false;
						},
						getFlag() {
							return null;
						},
						getVariable() {
							return null;
						},
						getEnv() {
							return null;
						},
					};

					const res = await other.externalSelect(callCtx, {
						params,
						actions,
					});

					return relationship.type === 'toMany' ? res : res[0];
				};
			}

			return agg;
		},
		<GraphqlSchemaSynthetics>{},
	);
}

export class Graphql {
	env: EnvironmentContextInterface;
	settings: GraphqlJSON;

	constructor(env: EnvironmentContextInterface, settings: GraphqlJSON) {
		this.env = env;
		this.settings = settings;
	}

	getGraphqlType(type: string): string {
		return this.env.getTyping().getType(type).alias.graphql;
	}

	toString(): string {
		const types = Object.values(this.env.getSchemas())
			.map((schema) => {
				const builder = new BuilderGraphql(this.env);

				builder.addSchema(schema);

				return builder.toString();
			})
			.join('\n');

		const queries = Object.entries(this.settings.query).reduce(
			(agg, [key, query]) => {
				const service = this.env.getService(query.schema);

				const type = this.env.formatName(
					service.getModel().getReference(),
				);
				const single = query.single || false;

				const primaries = service.getModel().getPrimaryFields();

				const params = primaries
					.map((field) => {
						const primaryType = this.getGraphqlType(field.getInfo().type);

						return `${field.getReference()}: ${primaryType}!`;
					})
					.concat(
						Object.entries(service.getSelectActionTypes() || {}).map(
							([action, type]) => {
								return `${action}: ${this.getGraphqlType(type)}`;
							},
						),
					);

				agg[`${key}(${params.join(', ')})`] = single ? type : `[${type}]`;

				return agg;
			},
			{},
		);

		let custom = '';
		if (this.settings.customTypes) {
			custom =
				Object.keys(this.settings.customTypes)
					.map((type) => 'scalar ' + type)
					.join('\n') + '\n';
		}

		return `${custom}${types}\n${dictToGraphql(this.env, queries, 'Query')}`;
	}

	toResolvers(): GraphqlSchemaResolvers {
		const resolvers: GraphqlSchemaResolvers = {};

		// Add the collection resolvers
		Object.values(this.env.getSchemas()).reduce((agg, schema) => {
			const resolvers = createSchemaResolver(
				this.env,
				this.env.getService(schema.getReference()),
			);

			if (Object.keys(resolvers).length > 0) {
				agg[this.env.formatName(schema.getReference())] = resolvers;
			}

			return agg;
		}, resolvers);

		// TODO: I need to add types to resolvers
		resolvers['Query'] = Object.entries(this.settings.query).reduce(
			(agg, [key, query]) => {
				const service = this.env.getService(query.schema);
				const model = service.getModel();
				const single = query.single || false;

				agg[key] = async (
					_: GraphqlGenericType,
					actions: GraphqlGenericType,
				) => {
					// This is the code that runs to process joins
					const params = {};
					const primaries = model.getPrimaryFields();

					// translate from reference to structure
					for (const field of primaries) {
						field.write(params, actions[field.getReference()]);
					}

					// TODO: need to generate a security context here based on
					//   what is passed
					const callCtx = {
						hasPermission() {
							return true;
						},
						async hasClaim() {
							return true;
						},
						hasFlag() {
							return false;
						},
						getFlag() {
							return null;
						},
						getVariable() {
							return null;
						},
						getEnv() {
							return null;
						},
					};

					const res = await service.externalSelect(callCtx, {
						params,
						actions,
					});

					return single ? res[0] : res;
				};

				return agg;
			},
			{},
		);

		return resolvers;
	}
}
