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
			type: 'timestamp_ms',
		},
	},
	structure: {
		id: 'id',
		name: 'name',
		createdAt: 'createdAt',
	},
	hooks: {
		createdAt: 'createTimestamp', // set to right now on create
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
`@bmoor/context`), plus a `getEnv()` that returns the environment. Joins need it to find the
other services. For partial updates, pass `updateSchema` (a synthetic schema from
`@bmoor/schema`) and updates are validated against it.

### Searching and `onDeflate`

What you search for is deflated like a record is, one value at a time: ids, `params`, `where`
and joins. If a hook lowercases emails on the way into storage, searching for `Bob@X.com`
finds `bob@x.com`. That asks two things of an `onDeflate` hook:

- It can be handed a datum with only one field, so check that a value is there first.
- What you read has to deflate back to what's stored. Lowercasing does, since doing it twice
  changes nothing. If it adds a prefix, `onRead` has to take it off, or reading by an id you
  were just given won't find it.

### Joins

`joins` fills in the mounts of a model's relationships, named by the relationship's
reference:

```ts
// author has {reference: 'author-posts', type: 'toMany', mount: 'posts', fields: ['id'],
// other: 'post', otherFields: ['authorId']}
await authors.select(callCtx, {
	joins: {
		'author-posts': {
			where: {conditions: [{path: 'views', operator: 'gt', value: 10}]},
			sort: [{path: 'views', ascending: false}],
			joins: {'post-comments': {}}, // joins on what was joined
		},
	},
});
// [{id: 'a-1', name: 'Bob', posts: [{id: 'p-2', authorId: 'a-1', views: 20}]}]
```

The service does the joining, not the adapter. It reads the other model through that model's
own service, so its controller and hooks run, and the two can be in different storage. It's
one read for each relationship, however many records there are.

- Nothing related is `null` for a `toOne` and `[]` for a `toMany`. Every record comes back
  either way, so `where` in a join only narrows down what gets mounted.
- A mount in a list (`items[].product`) is joined for each item.
- If the join field is a list (`tagIds`), it joins on any of its values.
- Records that share a related one share the same object.
- You can't sort or filter a model by what's joined to it, or limit how many are mounted.
- `externalSelect` takes external paths in the joins too, and the mount has to be external.

### Installing

`install` gets an adapter's storage ready for a model: it makes the table, file or index if
there isn't one, and updates it to fit the model otherwise. Nothing calls it for you, so put
all of your services in a script and run that whenever a model changes:

```ts
for (const service of [authors, posts]) {
	await service.settings.adapter.install(service.getModel());
}
```

It never drops anything, and throws on a change that could lose data. What that is depends on
the adapter, see its README. `install` is optional for an adapter you write yourself.

`@bmoor/adapter-memory` is a complete adapter to test with or copy from. If your storage
can't filter or sort, `selectRows` answers a read from a list of rows:

```ts
async read(ctx, request) {
	return selectRows(await loadRows(request.select.models[0].name), request);
}
```

`buildMatcher(where, fields)`, `sortRows`, `offsetRows` and `pickRows(rows, fields)` are the
steps on their own, so an adapter can use the matcher to find the rows to update or delete.
How they behave:

- Rows can be nested (`{owner: {name: 'Ann'}}`) or flat by storage path
  (`{'owner.name': 'Ann'}`).
  They come back the way they went in, and a service expects nested ones.
- Only the model's fields come back, a stored row can have more than that. A request without
  fields gets all of it.
- `eq` with null matches null and missing values. An undefined value matches nothing.
- Types don't mix: `'10'` never matches `10`, so turn text into numbers first.
- Lists (`tags[].name`, or a field with `isMany`) match if any item does. `buildMatcher` needs
  the request's `fields` to know about `isMany`.
- Nulls sort first ascending, last descending.
- No `where` matches every row, an empty `or` matches none.
- A request for more than one model throws. Services don't make those, they join through each
  other.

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

## Types

A type can say what it is on the outside, in the `external*` methods and GraphQL. Fields don't have
to set anything for it, and the model doesn't need an `external` structure:

| | Model | Outside |
| --- | --- | --- |
| `timestamp_ms` | `1704153600000` | `'2024-01-02T00:00:00.000Z'` |
| `timestamp_s` | `1704153600` | `'2024-01-02T00:00:00.000Z'` |
| `datetime` | `new Date(1704153600000)` | `'2024-01-02T00:00:00.000Z'` |

Coming in, `2024-01-02` works too, and a time without a zone is utc. Anything else throws
`BM_MODELING_DATE`. The timestamp hooks write what the field's type is. The timestamps are the same
number in every storage, a `datetime` uses the storage's own type if it has one.

To add your own, say what it is and how it converts:

```ts
import {converter, types} from '@bmoor/modeling';

// a number everywhere, but '#0000ff' on the outside
types.addType('color', {
	alias: {
		json: 'number',
		typescript: 'number',
		python: 'int',
		graphql: 'Int', // only used if a field keeps it on the outside
		external: 'string',
	},
	validations: ['number', 'int'],
});

converter.addConverter(
	'color',
	'string',
	(v: number) => '#' + v.toString(16).padStart(6, '0'),
);
converter.addConverter('string', 'color', (v: string) =>
	parseInt(v.substring(1), 16),
);
```

Then it's `type: 'color'` on a field. Do this before you make the models, they look it up once.

- `external` has to be a json type: `string`, `number`, `int`, `float`, `boolean`, `object` or
  `json`. Leave it out if the value already is one.
- These converters get one value at a time, never a list or a null.
- Adapters keep their own types. For sql give it a column type:
  `new SqlAdapter({types: {color: 'INTEGER'}, ...})`. The others store the value as it is.
- A field's own `external` wins over its type's, so `external: 'color'` keeps the number.
- If you have a `Typing` of your own instead of `types`, pass it to both:
  `new ModelContext(hooks, converter, typing)` and `new EnvironmentContext(typing)`.

`BuilderGraphql` writes the GraphQL type for one model:

```ts
import {BuilderGraphql} from '@bmoor/modeling';

const builder = new BuilderGraphql(env);
builder.addSchema(env.getSchema('author'));

builder.toString();
// type author {
// 	id: ID!
// 	name: String!
// 	createdAt: String
// }
```

## Thoughts

In the former version of this, I had internal and external schemas. The problem became, which do you write your logic against? Instead, I want to create external - internal - storage schemas. External and storage will be extensions of internal fields. All create, read, update, delete, etc actions will be written against the internal structure
