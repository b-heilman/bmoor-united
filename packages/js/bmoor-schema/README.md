# @bmoor/schema

Describe the shape of your data once, then validate it, resolve the relationships
between schemas, and generate TypeScript and JSON Schema from it.

## Where it fits

Depends on `@bmoor/path` (each field reads and writes at a path), `@bmoor/object`,
`@bmoor/string`, `@bmoor/compare` and `@bmoor/error`. `@bmoor/modeling` builds models on
top of schemas, and `@bmoor/modeling-services` serves them over GraphQL.

The main pieces:

- `Schema`: fields (`info`), where each one lives in the object (`structure`), and
  `relationships` to other schemas.
- `Dictionary`: every schema plus the type definitions. It resolves relationships by
  reference.
- `Validator`: checks objects against a schema, following mounted relationships.
- `SyntheticField`: reuses a field from another schema, for example to describe what an
  update may contain.

## Usage

```ts
import {
	Dictionary,
	FieldNeed,
	Schema,
	SyntheticField,
	generateTypescript,
	types,
	validator,
} from '@bmoor/schema';

const dict = new Dictionary(types);

dict.addSchema(
	new Schema({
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
		},
		structure: {
			id: 'id',
			name: 'name',
		},
	}),
);

dict.addSchema(
	new Schema({
		reference: 'blog-post',
		info: {
			id: {
				type: 'string',
				primary: true,
			},
			title: {
				type: 'string',
				need: FieldNeed.required,
			},
			authorId: {
				type: 'string',
			},
			author: {
				type: 'object',
			},
		},
		structure: {
			id: 'id',
			title: 'title',
			authorId: 'authorId',
			author: 'author',
		},
		relationships: [
			{
				reference: 'author',
				type: 'toOne',
				mount: 'author', // the nested author is stored on this field
				fields: ['authorId'],
				other: 'author',
				otherFields: ['id'],
			},
		],
	}),
);

validator.setDictionary(dict);

const post = dict.getSchema('blog-post');

// the mounted author gets validated against its own schema
await validator.validateSchema(post, {
	id: 'p-1',
	title: 7,
	author: {
		id: 'a-1',
	},
});
// [
// 	{field: 'title', error: 'is not a string'},
// 	{field: 'author.name', error: 'is required'},
// ]

generateTypescript(dict, post);
// interface blogPost {
// 	id: string
// 	title: string
// 	authorId: string
// 	author: author
// }
```

## Types

| Type | Is a | On the outside |
| --- | --- | --- |
| `string` | string | |
| `number`, `int`, `float` | number | |
| `boolean` | boolean | |
| `object`, `json` | object, `json` is any structured value | |
| `timestamp_ms`, `timestamp_s` | whole number since the epoch, in ms or seconds | `string` |
| `datetime` | `Date` | `string` |

They're in [typing.ts](./src/typing.ts). `addSchema` throws if a field's type isn't one of them, so
add your own before the schemas that use it:

```ts
import {types, validator} from '@bmoor/schema';

types.addType('color', {
	alias: {
		json: 'number',
		typescript: 'number',
		python: 'int',
		external: 'string', // optional, what it is on the outside
	},
	validations: ['number', 'color'], // optional, run in this order
});

validator.addValidation('color', async (value) => {
	if (value >= 0 && value <= 0xffffff) {
		return null;
	} else {
		return 'is not a color';
	}
});
```

The outside gets json, so `external` has to be `string`, `number`, `int`, `float`, `boolean`,
`object` or `json`. Anything else throws `BM_SCHEMA_TYPE_EXTERNAL`. This package only keeps it,
[modeling](../bmoor-modeling/README.md#types) does the converting.

A list is `isMany: true` on the
item's type (or a path ending in `[]`), there's no array type. For a list of objects, put
the `[]` in the path of each field (`items[].name`): every item is checked on its own, and
errors name it (`items[1].name`).

A synthetic schema borrows fields, so the same rules apply to a partial object:

```ts
const update = new Schema({
	reference: 'blog-post-update',
	structure: [
		new SyntheticField({
			path: 'title',
			extends: post.getField('title'),
		}),
	],
});

await validator.validateSchema(update, {title: 5});
// [{field: 'title', error: 'is not a string'}]
```

`generateJsonSchema(dict, schema)` builds a JSON Schema, and `schema.implode` /
`schema.explode` convert between the nested shape and a flat object keyed by field
reference.
