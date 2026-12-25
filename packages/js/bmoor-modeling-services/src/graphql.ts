import {isDeepStrictEqual} from 'node:util';

import {create} from '@bmoor/error';
import {
	BuilderGraphql,
	EnvironmentContextInterface,
	ModelFieldInterface,
	ModelInterface,
	ServiceContextInterface,
	ServiceInterface,
	ServiceSelectCondition,
	ServiceSelectExpression,
	buildRelatedSelect,
	dictToGraphql,
	fromExternalValue,
	isTimestamp,
	pathToKeys,
	readJoinValue,
	selectRelated,
	stripList,
	textToTimestamp,
	trackScalar,
	wrapMany,
} from '@bmoor/modeling';
import type {
	FieldReference,
	RelationshipJSON,
	RelationshipReference,
	SchemaInterface,
} from '@bmoor/schema';

import type {
	GraphqlGenericType,
	GraphqlJSON,
	GraphqlMount,
	GraphqlResolver,
	GraphqlResolvers,
	GraphqlTypeName,
	GraphqlTypeResolvers,
} from './graphql.interface.ts';

type Origin = {
	record: GraphqlGenericType; // the model's own version, before it was inflated
	indexes: number[]; // one for each list passed through
};

// the mounts waiting on the same read, they all have the same filters.  Results are in the same order as the lists
type Batch = {
	filters: ServiceSelectCondition[];
	lists: unknown[][];
	results: Promise<GraphqlGenericType[][]>;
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

// the external version, that remembers its record
function inflateTracked(
	service: ServiceInterface,
	ctx: ServiceContextInterface,
	records: GraphqlGenericType[],
): GraphqlGenericType[] {
	return records.map((record) => {
		const rtn = <GraphqlGenericType>service.inflate(ctx, record);

		origins.set(rtn, {
			record,
			indexes: [],
		});

		return rtn;
	});
}

function withFilters(filters: ServiceSelectCondition[]): {
	where?: ServiceSelectExpression;
} {
	if (filters.length) {
		return {
			where: {
				conditions: filters,
			},
		};
	} else {
		return {};
	}
}

// graphql calls the resolver of a mount once for each parent.  The ones it calls together
// get collected, so they can share a read
function createMountReader(
	other: ServiceInterface,
	relationship: RelationshipJSON,
): (
	ctx: ServiceContextInterface,
	values: unknown[],
	filters: ServiceSelectCondition[],
) => Promise<GraphqlGenericType[]> {
	// by context, what one user can see should never end up with another
	const waiting = new WeakMap<ServiceContextInterface, Set<Batch>>();

	return async function (ctx, values, filters) {
		let batches = waiting.get(ctx);
		if (!batches) {
			batches = new Set();

			// a server doesn't have to use a context, then there's nothing to share a read by
			if (ctx) {
				waiting.set(ctx, batches);
			}
		}

		let batch: Batch = null;
		for (const other of batches) {
			if (isDeepStrictEqual(other.filters, filters)) {
				batch = other;
			}
		}

		if (!batch) {
			const lists: unknown[][] = [];

			const created: Batch = {
				filters,
				lists,
				results: (async () => {
					// lets every resolver that's ready add its values first
					await new Promise((resolve) => setImmediate(resolve));

					batches.delete(created);

					const {records, matches} = await selectRelated(
						ctx,
						other,
						relationship,
						lists,
						withFilters(filters),
					);
					const inflated = inflateTracked(
						other,
						ctx,
						<GraphqlGenericType[]>records,
					);

					return matches.map((positions) =>
						positions.map((pos) => inflated[pos]),
					);
				})(),
			};

			batches.add(created);
			batch = created;
		}

		const position = batch.lists.push(values) - 1;

		return (await batch.results)[position];
	};
}

// args are named by field reference, but hold external values
function readArg(
	model: ModelInterface,
	field: ModelFieldInterface,
	value: unknown,
): unknown {
	const type = field.getType();

	if (model.getExternalFields().includes(field)) {
		return fromExternalValue(model, field, value);
	} else if (isTimestamp(type) && field.getExternalType() === 'string') {
		// the arg is still a string, even without a place in the external structure
		return textToTimestamp(type, value);
	} else {
		// not external, so there's nothing to convert
		return value;
	}
}

function getFilterFields(
	model: ModelInterface,
	refs: FieldReference[],
): ModelFieldInterface[] {
	return (refs || []).map((ref) => {
		const field = model.getField(ref);

		if (field) {
			return field;
		} else {
			throw create('filter is not a field', {
				code: 'BM_MODELING_SERVICES_FILTER',
				context: {
					model: model.getReference(),
					filter: ref,
				},
			});
		}
	});
}

// only for the args that were passed, null looks for what's missing
function readFilters(
	model: ModelInterface,
	fields: ModelFieldInterface[],
	args: GraphqlGenericType,
): ServiceSelectCondition[] {
	const rtn: ServiceSelectCondition[] = [];

	for (const field of fields) {
		const arg = args[field.getReference()];

		if (arg !== undefined) {
			const path = field.getPath();
			const {type, storage, isMany} = field.getInfo();
			// it's one value in storage, so there are no items to look through
			const isConverted = storage && storage !== type;

			// lists get compared item by item, so any of the values can match
			if (isMany && !isConverted && Array.isArray(arg)) {
				rtn.push({
					path,
					operator: 'in',
					value: arg.map((v) => readArg(model, field, v)),
				});
			} else {
				rtn.push({
					path,
					operator: 'eq',
					value: readArg(model, field, arg),
				});
			}
		}
	}

	return rtn;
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
	mounts: Record<RelationshipReference, GraphqlMount>,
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
			const settings = mounts[relationship.reference] || {};
			const filterFields = getFilterFields(otherModel, settings.filters);
			const readMount = createMountReader(other, relationship);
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

			addResolver(rtn, type, last, async (src, args, ctx) => {
				const origin = getOrigin(model, src);

				// This is the code that runs to process joins
				const values = relationship.fields.map((ref) =>
					readJoinValue(
						model.getField(ref),
						mount.getPath(),
						origin.record,
						origin.indexes,
					),
				);

				const filters = readFilters(otherModel, filterFields, args || {});
				const actions = Object.assign({}, args);
				for (const field of filterFields) {
					delete actions[field.getReference()];
				}

				let res = [];
				if (Object.keys(actions).length) {
					// an action runs on the results of one parent, so these can't share a read
					const query = buildRelatedSelect(
						otherModel,
						relationship,
						[values],
						withFilters(filters),
					);

					if (query) {
						query.actions = actions;
						res = inflateTracked(
							other,
							ctx,
							<GraphqlGenericType[]>await other.select(ctx, query),
						);
					}
				} else {
					res = await readMount(ctx, values, filters);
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

	// a typo in here would just look like a filter that's not there
	checkMounts(): void {
		for (const [ref, mounts] of Object.entries(
			this.settings.mounts || {},
		)) {
			const schema = this.env.getSchema(ref);

			for (const name of Object.keys(mounts)) {
				const relationship = schema && schema.getRelationship(name);

				if (!relationship || !relationship.mount) {
					throw create('relationship has no mount', {
						code: 'BM_MODELING_SERVICES_MOUNT',
						context: {
							schema: ref,
							relationship: name,
						},
					});
				}
			}
		}
	}

	getMounts(
		schema: SchemaInterface,
	): Record<RelationshipReference, GraphqlMount> {
		return (this.settings.mounts || {})[schema.getReference()] || {};
	}

	toString(): string {
		this.checkMounts();

		const types = Object.values(this.env.getSchemas())
			.map((schema) => {
				const builder = new BuilderGraphql(this.env, this.scalars);
				const filters = {};

				for (const [ref, mount] of Object.entries(
					this.getMounts(schema),
				)) {
					const {other} = schema.getRelationship(ref);

					filters[ref] = getFilterFields(
						this.env.getService(other).getModel(),
						mount.filters,
					).map((field) => field.getReference());
				}

				builder.addSchema(schema, filters);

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
						getFilterFields(service.getModel(), query.filters).map(
							(field) => {
								return `${field.getReference()}: ${wrapMany(this.getGraphqlType(field.getExternalType()), field.getInfo())}`;
							},
						),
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
		this.checkMounts();

		const resolvers: GraphqlResolvers = {};

		// Add the collection resolvers
		for (const schema of Object.values(this.env.getSchemas())) {
			const typeResolvers = createSchemaResolvers(
				this.env,
				this.env.getService(schema.getReference()),
				this.getMounts(schema),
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

				const fields = model
					.getPrimaryFields()
					.concat(getFilterFields(model, query.filters));

				agg[key] = async (_, actions, ctx) => {
					const records = await service.select(
						ctx,
						Object.assign(
							{
								actions,
							},
							withFilters(readFilters(model, fields, actions)),
						),
					);
					const res = inflateTracked(
						service,
						ctx,
						<GraphqlGenericType[]>records,
					);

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
