# @bmoor/modeling

Models are schemas that know how to be stored: hooks run on create, read and update,
values convert between types, and a `Service` runs the reads and writes through an
adapter you supply.

## Where it fits

Depends on `@bmoor/schema` (a `Model` is a `Schema`), `@bmoor/path`, `@bmoor/compiler`,
`@bmoor/object` and `@bmoor/context`. It is where the data modeling family meets
storage: you write the adapter for your database, and `@bmoor/modeling-services` puts a
GraphQL API in front of the services.

The main pieces:

- `ModelContext`: the shared hooks and converters.
- `Model`: a schema plus per-field hooks, and optional `external` and `storage` shapes.
- `Service`: create, read, update, delete and select for one model, through an adapter.
  It runs an optional controller (permission checks) and validator.
- `EnvironmentContext`: a `Dictionary` of every model, plus the services that run them.

## Usage

```ts
import {
	EnvironmentContext,
	Model,
	ModelContext,
	Service,
	converter,
	hooks,
	types,
} from '@bmoor/modeling';
import {FieldNeed, validator} from '@bmoor/schema';

const ctx = new ModelContext(hooks, converter);
const env = new EnvironmentContext(types);

const authorModel = new Model(ctx, {
	reference: 'author',
	info: {
		id: {
			type: 'string',
			primary: true,
		},
		name: {
			type: 'string',
			need: FieldNeed.required,
		},
		createdAt: {
			type: 'number',
		},
	},
	structure: {
		id: 'id',
		name: 'name',
		createdAt: 'createdAt',
	},
	hooks: {
		createdAt: 'createTimestamp', // set to Date.now() on create
	},
});

// the adapter is the only part that talks to storage
const adapter = {
	async create(ctx, request) {
		return db.insert(request.model.name, request.params);
	},
	async read(ctx, request) {
		return db.select(request);
	},
	async update(ctx, request) {
		return db.update(request);
	},
};

const authors = new Service(authorModel, {
	adapter,
	validator, // optional, without it nothing is validated
});

env.addService(authors);
validator.setDictionary(env);

await authors.create(callCtx, [{id: 'a-1', name: 'Bob'}]);
// [{id: 'a-1', name: 'Bob', createdAt: 1797650677342}]

await authors.create(callCtx, [{id: 'a-2'}]);
// throws 'validation failed', code BM_MODELING_VALIDATION, with
// context.errors: [{field: 'name', error: 'is required'}]

await authors.read(callCtx, {id: 'a-1'}); // one id or a list, always returns a list

// select uses the model's paths, the service turns them into storage paths
await authors.select(callCtx, {
	params: {name: 'Bob'}, // shorthand for eq conditions
	where: {
		join: 'or',
		conditions: [
			{path: 'createdAt', operator: 'gte', value: 1797650000000},
			{path: 'id', operator: 'in', value: ['a-1', 'a-3']},
		],
	},
	sort: [{path: 'name', ascending: true}],
	offset: {start: '0', limit: 20},
});
```

`externalSelect` takes the same query in external paths and values. Fields left out of the
`external` structure can't be used there.

`callCtx` is the caller's security context (`ContextSecurityInterface` from
`@bmoor/context`). For partial updates, pass `updateSchema` (a synthetic schema from
`@bmoor/schema`) and updates are validated against it.

`@bmoor/adapter-memory` is a complete adapter to test with or copy from. If your storage
can't filter or sort, `selectRows` answers a read from a list of rows:

```ts
async read(ctx, request) {
	return selectRows(await loadRows(request.select.models[0].name), request);
}
```

`buildMatcher(where, fields)`, `sortRows` and `offsetRows` are the steps on their own, so an
adapter can use the matcher to find the rows to update or delete. How they behave:

- Rows can be nested (`{owner: {name: 'Ann'}}`) or flat by storage path
  (`{'owner.name': 'Ann'}`).
  They come back as they went in, and a service expects nested ones.
- `eq` with null matches null and missing values. An undefined value matches nothing.
- Types don't mix: `'10'` never matches `10`, so turn text into numbers first.
- Lists (`tags[].name`, or a field with `isMany`) match if any item does. `buildMatcher` needs
  the request's `fields` to know about `isMany`.
- Nulls sort first ascending, last descending.
- No `where` matches every row, an empty `or` matches none.
- Joins aren't supported yet and throw.

A field can be another type in storage or outside. Give it a `storage` or `external` type
and put it in that structure:

```ts
info: {
	tags: {
		type: 'json',
		storage: 'string', // converted on the way in and out of the adapter
	},
},
structure: {
	tags: 'tags',
},
storage: {
	tags_json: 'tags',
},
```

A list has to be a list in every structure: `tags[].name` can be stored as `tag_names[]` or
`labels[].text`, but `new Model` throws for `tag_names`.

Every model needs a primary field, `new Model` throws without one. Mark several fields
`primary` for a composite key.

`new Model` throws if a type has no converter in both directions, so call
`converter.addConverter(from, to, fn)` first.

`BuilderGraphql` writes the GraphQL type for one model:

```ts
import {BuilderGraphql} from '@bmoor/modeling';

const builder = new BuilderGraphql(env);
builder.addSchema(env.getSchema('author'));

builder.toString();
// type author {
// 	id: ID!
// 	name: String!
// 	createdAt: Float
// }
```

## Thoughts

In the former version of this, I had internal and external schemas. The problem became, which do you write your logic against? Instead, I want to create external - internal - storage schemas. External and storage will be extensions of internal fields. All create, read, update, delete, etc actions will be written against the internal structure
