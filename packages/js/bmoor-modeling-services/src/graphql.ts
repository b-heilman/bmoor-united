import {
	BuilderGraphql,
	EnvironmentContextInterface,
	ModelFieldInterface,
	ModelInterface,
	ServiceContextInterface,
	ServiceInterface,
	dictToGraphql,
	fromExternalValue,
	pathToKeys,
	stripList,
	trackScalar,
	wrapMany,
} from '@bmoor/modeling';
import type {FieldInterface} from '@bmoor/schema';

import type {
	GraphqlGenericType,
	GraphqlJSON,
	GraphqlResolver,
	GraphqlResolvers,
	GraphqlTypeName,
	GraphqlTypeResolvers,
} from './graphql.interface.ts';

type Origin = {
	record: GraphqlGenericType; // the model's own version, before it was inflated
	indexes: number[]; // one for each list passed through
};

// which record an object handed to graphql came from, and where it sat in the record's
// lists, so a mount can read join fields that aren't on the object or aren't external
const origins = new WeakMap<GraphqlGenericType, Origin>();

function getOrigin(
	model: ModelInterface,
	src: GraphqlGenericType,
): Origin {
	const origin = origins.get(src);

	if (origin) {
		return origin;
	} else {
		// the app's own resolver made this one, all it can have is the external version
		return {
			record: model.fromInflated(src),
			indexes: [],
		};
	}
}

function trackObject(
	value: GraphqlGenericType,
	origin: Origin,
): GraphqlGenericType {
	const rtn = Object.assign({}, value);

	origins.set(rtn, origin);

	return rtn;
}

function trackList(
	list: GraphqlGenericType[],
	{record, indexes}: Origin,
): GraphqlGenericType[] {
	if (!list) {
		return null;
	} else {
		return list.map((item, i) => {
			const origin = {
				record,
				indexes: indexes.concat(i),
			};

			if (!item) {
				return null;
			} else if (Array.isArray(item)) {
				return trackList(item, origin);
			} else {
				return trackObject(item, origin);
			}
		});
	}
}

// how many lists the field and the mount are both inside of
function countSharedLists(fieldPath: string, mountPath: string): number {
	const fieldLists = fieldPath.split('[]').slice(0, -1);
	const mountLists = mountPath.split('[]').slice(0, -1);

	let rtn = 0;
	while (
		rtn < fieldLists.length &&
		rtn < mountLists.length &&
		fieldLists[rtn] === mountLists[rtn]
	) {
		rtn++;
	}

	return rtn;
}

// a field in the same list as the mount reads as an array, so follow the indexes down to
// the mount's own item
function readJoinValue(
	field: FieldInterface,
	mountPath: string,
	{record, indexes}: Origin,
): unknown {
	const shared = countSharedLists(field.getPath(), mountPath);

	let rtn = field.read(record);
	for (const index of indexes.slice(0, shared)) {
		if (rtn) {
			rtn = rtn[index];
		}
	}

	return rtn;
}

// params are the model's own paths and values, what comes back is external
async function selectTracked(
	service: ServiceInterface,
	ctx: ServiceContextInterface,
	params: GraphqlGenericType,
	actions: GraphqlGenericType,
): Promise<GraphqlGenericType[]> {
	const records = await service.select(ctx, {
		params,
		actions,
	});

	return records.map((record) => {
		const rtn = <GraphqlGenericType>service.inflate(ctx, record);

		origins.set(rtn, {
			record,
			indexes: [],
		});

		return rtn;
	});
}

// args are named by field reference, but hold external values
function readArg(
	model: ModelInterface,
	field: ModelFieldInterface,
	value: unknown,
): unknown {
	if (model.getExternalFields().includes(field)) {
		return fromExternalValue(model, field, value);
	} else {
		// not external, so there's nothing to convert
		return value;
	}
}

function addResolver(
	rtn: GraphqlResolvers,
	type: GraphqlTypeName,
	field: string,
	resolver: GraphqlResolver,
) {
	let resolvers = rtn[type];
	if (!resolvers) {
		resolvers = {};
		rtn[type] = resolvers;
	}

	resolvers[field] = resolver;
}

// a mount at a.b.c lands on the nested graphql type for a.b, the same names
// dictToGraphql gives those types
function createSchemaResolvers(
	nexus: EnvironmentContextInterface,
	service: ServiceInterface,
): GraphqlResolvers {
	const rtn: GraphqlResolvers = {};
	const model = service.getModel();
	const visible = model.getExternalFields();

	for (const relationship of model.getRelationships()) {
		const mount = model.getField(relationship.mount);

		// only visible mounts can be resolved, otherwise there's nowhere to put it
		if (mount && visible.includes(mount)) {
			const other = nexus.getService(relationship.other);
			const otherModel = other.getModel();
			const keys = pathToKeys(mount.getExternalPath());
			const last = stripList(keys.pop());

			let type = nexus.formatName(model.getReference());
			for (const key of keys) {
				const name = stripList(key);

				addResolver(rtn, type, name, async (src) => {
					if (name === key) {
						return trackObject(src[name], getOrigin(model, src));
					} else {
						return trackList(src[name], getOrigin(model, src));
					}
				});

				type = nexus.formatName(type + '_' + name);
			}

			addResolver(rtn, type, last, async (src, actions, ctx) => {
				const origin = getOrigin(model, src);

				// This is the code that runs to process joins
				const params = {};
				let joinable = true;
				relationship.otherFields.forEach((targetRef, i) => {
					const value = readJoinValue(
						model.getField(relationship.fields[i]),
						mount.getPath(),
						origin,
					);

					if (value === undefined || value === null) {
						joinable = false;
					} else {
						otherModel.getField(targetRef).write(params, value);
					}
				});

				// without every join value the select would match records that aren't related
				let res = [];
				if (joinable) {
					res = await selectTracked(other, ctx, params, actions);
				}

				if (relationship.type === 'toMany') {
					return res;
				} else {
					return res[0];
				}
			});
		}
	}

	return rtn;
}

// the security context comes from the graphql server's context, the app builds it per
// request, so resolvers just hand it to the services
export class Graphql {
	env: EnvironmentContextInterface;
	settings: GraphqlJSON;
	scalars: Set<string>; // each gets declared once at the top of the document

	constructor(env: EnvironmentContextInterface, settings: GraphqlJSON) {
		this.env = env;
		this.settings = settings;
		this.scalars = new Set(Object.keys(settings.customTypes || {}));
	}

	getGraphqlType(type: string): string {
		return trackScalar(
			this.scalars,
			this.env.getTyping().getType(type).alias.graphql,
		);
	}

	toString(): string {
		const types = Object.values(this.env.getSchemas())
			.map((schema) => {
				const builder = new BuilderGraphql(this.env, this.scalars);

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
						const primaryType = this.getGraphqlType(
							field.getExternalType(),
						);

						return `${field.getReference()}: ${primaryType}!`;
					})
					.concat(
						// filters are optional, leave them off and everything comes back
						(query.filters || []).map((ref) => {
							const field = service.getModel().getField(ref);

							return `${ref}: ${wrapMany(this.getGraphqlType(field.getExternalType()), field.getInfo())}`;
						}),
					)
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

		// everything above adds the scalars it used
		const scalars = Array.from(this.scalars)
			.map((type) => `scalar ${type}\n`)
			.join('');

		return `${scalars}${types}\n${dictToGraphql(this.env, queries, 'Query')}`;
	}

	toResolvers(): GraphqlResolvers {
		const resolvers: GraphqlResolvers = {};

		// Add the collection resolvers
		for (const schema of Object.values(this.env.getSchemas())) {
			const typeResolvers = createSchemaResolvers(
				this.env,
				this.env.getService(schema.getReference()),
			);

			for (const [type, fields] of Object.entries(typeResolvers)) {
				resolvers[type] = Object.assign(resolvers[type] || {}, fields);
			}
		}

		resolvers['Query'] = Object.entries(this.settings.query).reduce(
			(agg, [key, query]) => {
				const service = this.env.getService(query.schema);
				const model = service.getModel();
				const single = query.single || false;

				agg[key] = async (_, actions, ctx) => {
					// translate from reference to structure
					const params = {};
					const fields = model
						.getPrimaryFields()
						.concat(
							(query.filters || []).map((ref) => model.getField(ref)),
						);

					for (const field of fields) {
						const arg = actions[field.getReference()];

						if (arg !== undefined) {
							field.write(params, readArg(model, field, arg));
						}
					}

					const res = await selectTracked(service, ctx, params, actions);

					if (single) {
						return res[0];
					} else {
						return res;
					}
				};

				return agg;
			},
			<GraphqlTypeResolvers>{},
		);

		return resolvers;
	}
}
