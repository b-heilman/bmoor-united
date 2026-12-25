import {ApolloServer} from '@apollo/server';

import {ContextualError, create} from '@bmoor/error';
import {
	EnvironmentContext,
	Model,
	ModelContext,
	Service,
	converter,
	hooks,
	types,
} from '@bmoor/modeling';
import type {
	ModelJSON,
	ServiceAdapterInterface,
	ServiceContextInterface,
} from '@bmoor/modeling';
import {Graphql} from '@bmoor/modeling-services';
import {Validator, validator as baseValidator} from '@bmoor/schema';

import type {StudioWarning} from './studio.interface.ts';

export interface Environment {
	env: EnvironmentContext;
	validator: Validator;
	warnings: StudioWarning[];
}

export interface GraphqlApi {
	schema: string;
	error: string;
	server: ApolloServer<ServiceContextInterface>;
}

const modelContext = new ModelContext(hooks, converter);

function checkHooks(json: ModelJSON): void {
	for (const [field, hook] of Object.entries(json.hooks || {})) {
		let ref = hook;
		if (typeof hook === 'object' && hook !== null && 'ref' in hook) {
			ref = hook.ref;
		}

		// functions don't survive json, so it has to be the name of one
		if (typeof ref !== 'string' || !hooks.getHook(ref)) {
			throw create('unknown hook', {
				code: 'STUDIO_UNKNOWN_HOOK',
				status: 400,
				context: {
					model: json.reference,
					field,
					hook,
				},
			});
		}
	}
}

export function buildModel(json: ModelJSON): Model {
	if (
		!json ||
		!json.reference ||
		typeof json.reference !== 'string' ||
		!json.info ||
		!json.structure
	) {
		throw create('not a model', {
			code: 'STUDIO_NOT_A_MODEL',
			status: 400,
		});
	}

	checkHooks(json);

	return new Model(modelContext, json);
}

// records keep the model's own structure in the studio, only their types are the outside ones
export function buildView(json: ModelJSON): Model {
	const settings = Object.assign({}, json, {
		info: {},
	});
	delete settings.external;

	for (const [ref, info] of Object.entries(json.info)) {
		settings.info[ref] = Object.assign({}, info);
		delete settings.info[ref].external;
	}

	return new Model(modelContext, settings);
}

function pointsToWaiting(json: ModelJSON, waiting: ModelJSON[]): boolean {
	const refs = waiting.map(({reference}) => reference);

	return Object.values(json.info).some(
		({truth}) =>
			truth &&
			truth.schema !== json.reference &&
			refs.includes(truth.schema),
	);
}

// a truth needs its schema to be there already, but the files can be in any order
function sortModels(models: ModelJSON[]): ModelJSON[] {
	const rtn: ModelJSON[] = [];

	let waiting = models;
	while (waiting.length) {
		const ready = waiting.filter(
			(json) => !pointsToWaiting(json, waiting),
		);

		if (ready.length) {
			rtn.push(...ready);
			waiting = waiting.filter((json) => !ready.includes(json));
		} else {
			// they point at each other, adding them is going to say so
			rtn.push(...waiting);
			waiting = [];
		}
	}

	return rtn;
}

// a relationship can be there before the model it needs, so that's not an error
function checkRelationships(env: EnvironmentContext): StudioWarning[] {
	const rtn: StudioWarning[] = [];

	for (const schema of env.getSchemas()) {
		const model = schema.getReference();

		for (const {
			reference,
			fields,
			other,
			otherFields,
		} of schema.getRelationships()) {
			const target = env.getSchema(other);

			if (!target) {
				rtn.push({
					model,
					message: `${reference} needs a model that isn't there: ${other}`,
				});
			} else if (
				fields.some((ref) => !schema.getField(ref)) ||
				otherFields.some((ref) => !target.getField(ref))
			) {
				rtn.push({
					model,
					message: `${reference} uses a field that isn't there`,
				});
			}
		}
	}

	return rtn;
}

export function buildEnvironment(
	models: ModelJSON[],
	adapter: ServiceAdapterInterface,
): Environment {
	const env = new EnvironmentContext(types);
	const validator = new Validator(baseValidator.index);

	for (const json of sortModels(models)) {
		env.addService(
			new Service(buildModel(json), {
				adapter,
				validator,
			}),
		);
	}

	validator.setDictionary(env);

	return {
		env,
		validator,
		warnings: checkRelationships(env),
	};
}

// models can be fine to work on, and still not be something graphql can serve
export function buildGraphql(env: EnvironmentContext): GraphqlApi {
	const schemas = env.getSchemas();

	if (schemas.length) {
		try {
			const query = {};

			for (const schema of schemas) {
				const ref = schema.getReference();

				query[env.formatName(ref)] = {
					schema: ref,
					single: true,
				};
			}

			const graphql = new Graphql(env, {query});
			const schema = graphql.toString();

			return {
				schema,
				error: null,
				server: new ApolloServer<ServiceContextInterface>({
					typeDefs: schema,
					resolvers: graphql.toResolvers(),
				}),
			};
		} catch (ex) {
			return {
				schema: null,
				error: (<Error | ContextualError>ex).message,
				server: null,
			};
		}
	} else {
		return {
			schema: null,
			error: 'there are no models yet',
			server: null,
		};
	}
}
