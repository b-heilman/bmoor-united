# @bmoor/adapter-mongo

Stores the rows of `@bmoor/modeling` services as mongo documents.

## Where it fits

Sits next to the other adapters in the data modeling family. You pass in the `Db` from the
`mongodb` driver, so the driver isn't a dependency. Filters and sorts are made to match the
same rows as `@bmoor/adapter-memory`.

## Usage

```ts
import {MongoClient} from 'mongodb';
import {MongoAdapter} from '@bmoor/adapter-mongo';
import {Service} from '@bmoor/modeling';

const client = new MongoClient('mongodb://localhost');

// one adapter can hold every model
const adapter = new MongoAdapter({
	db: client.db('blog'),
	// the model's reference is the collection name, unless it's in here
	collections: {
		author: 'authors',
	},
});

const authors = new Service(authorModel, {adapter});
```

Documents are nested the way the model's storage structure is: `info.title` is
`{info: {title}}` and `tags[].name` is `{tags: [{name}]}`.

## Ids

If the model doesn't use `_id`, mongo still makes one, but you'll never see it. Run
`await adapter.install(authorModel)` once to put a unique index on your own primary fields,
nothing else stops duplicates. It fails if there are duplicates already, and does nothing for
a model that's stored by `_id`. Documents don't have a schema, so other changes to the model
don't need anything. If you change the primary fields, drop the old index yourself.

To use mongo's `ObjectId`, store the primary field as `_id` and add a converter:

```ts
import {ObjectId} from 'mongodb';
import {Converter, Model, ModelContext, hooks} from '@bmoor/modeling';

const converter = new Converter({
	string: {
		objectId: (v: string) => new ObjectId(v),
	},
	objectId: {
		string: (v: ObjectId) => v.toString(),
	},
});

const authorModel = new Model(new ModelContext(hooks, converter), {
	reference: 'author',
	info: {
		id: {
			type: 'string',
			storage: 'objectId',
			primary: true,
		},
		name: {
			type: 'string',
		},
	},
	structure: {
		id: 'id',
		name: 'name',
	},
	storage: {
		_id: 'id',
		name: 'name',
	},
});
```

Leave the id out on create, and it comes back with the one that was made.

## How it behaves

- Values are forced to the field's type, in documents and in filters. A `datetime` is a mongo
  date.
- Lists match if any item does. Null matches a missing value too.
- An update replaces a whole list. Anything in its items that the model doesn't know is lost,
  the rest of the document is left alone.
- An update finds the ids, changes the rows, then reads them back. There's no transaction
  around that.
- Mongo can't set `info.title` if the document has `info: null`, so that update throws. The
  adapter won't write one, but something else might have.
- `json` and `object` fields compare like mongo does: the order of the keys matters, and an
  array matches if it's equal or has an equal item.
- Mongo doesn't look inside of lists in lists, so `x[][]` can be stored but not filtered.
- Select actions without an `fn` go to the adapter, and this one throws on them. It also
  throws on requests for more than one model, services join through each other instead.

## Specs

`npm test` runs against `mingo`, a copy of mongo's query language in javascript. To run the
same specs on a real server too, they make a database of their own and drop it after:

```bash
MONGO_URL=mongodb://localhost:27017 npm test
```
