# @bmoor/adapter-sql

Stores the rows of `@bmoor/modeling` services in postgres or sqlite.

## Where it fits

Sits next to the other adapters in the data modeling family. It writes the sql, your driver
runs it, so no driver is a dependency. Filters and sorts match the same rows as
`@bmoor/adapter-memory`, the specs compare the two on both databases.

## Usage

`query` runs one statement and returns its rows:

```ts
import {Pool} from 'pg';
import {SqlAdapter, postgres} from '@bmoor/adapter-sql';
import {Service} from '@bmoor/modeling';

const pool = new Pool();

// one adapter can hold every model
const adapter = new SqlAdapter({
	dialect: postgres,
	query: async (sql, params) => (await pool.query(sql, params)).rows,
	// the model's reference is the table name, unless it's in here
	tables: {
		author: 'public.authors',
	},
});

const authors = new Service(authorModel, {adapter});
```

For sqlite, with `node:sqlite` or `better-sqlite3`:

```ts
import {DatabaseSync} from 'node:sqlite';
import {SqlAdapter, sqlite} from '@bmoor/adapter-sql';

const db = new DatabaseSync('./data.db');

const adapter = new SqlAdapter({
	dialect: sqlite,
	query: async (sql, params) => db.prepare(sql).all(...params),
});
```

It needs sqlite 3.38 or up, for `RETURNING` and the json functions.

## Tables

`install` makes the table for a model, or adds the columns an existing one is missing:

```ts
await adapter.install(authorModel);
```

There's a column for each field, named by its storage path, so quote the ones with a dot or
brackets in your own sql: `"info.title"`, `"tags[].name"`. The primary fields are the primary
key. Everything else can be null, the model is what checks required fields.

When the model changes, run it again:

| Change | What happens |
| --- | --- |
| New field | adds a column, null for the rows that are there |
| Removed field | the column and its data stay |
| Renamed storage path | the same as one removed and one new, so the data doesn't move |
| Different type | throws `BM_ADAPTER_SQL_TYPE_CHANGED` |
| Different primary fields | throws `BM_ADAPTER_SQL_PRIMARY_CHANGED` |

It throws before it changes anything in that table. Do those changes, and moving data after a
rename, in your own sql first. Column types it would never pick itself, like a `VARCHAR` you
made by hand, are left alone. sqlite keeps some types in the same kind of column (`string`,
`datetime` and `json`, `int` and `boolean`), and `int` and the timestamps share one in both, so it
can't tell those apart. Going from `timestamp_ms` to `timestamp_s` doesn't convert what's there.

| Type | postgres | sqlite |
| --- | --- | --- |
| `string` | `TEXT` | `TEXT` |
| `number`, `float` | `DOUBLE PRECISION` | `REAL` |
| `int`, `timestamp_ms`, `timestamp_s` | `BIGINT` | `INTEGER` |
| `datetime` | `TIMESTAMPTZ` | `TEXT`, as iso text |
| `boolean` | `BOOLEAN` | `INTEGER` |
| `json`, `object`, and lists | `JSONB` | `TEXT` |

A type you added yourself needs a column type. The same setting replaces one from the table:

```ts
const adapter = new SqlAdapter({
	dialect: postgres,
	query,
	types: {
		uuid: 'UUID',
		string: 'VARCHAR(255)',
	},
});
```

Ids aren't made for you, unless it's a single `int` primary key in sqlite. For the others use an
`onCreate` hook, or change the column.

`timestamp_ms` and `timestamp_s` are plain numbers, not a postgres `TIMESTAMP`. Its own functions count in seconds, so
that's `to_timestamp("seenAt")` for a `timestamp_s` and `to_timestamp("createdAt" / 1000.0)` for a
`timestamp_ms`. A `datetime` works with them as it is. Postgres keeps microseconds and a `Date` only
ms, so the rest is lost on what something else wrote.

Values are forced to the field's type both ways, so it doesn't matter that some drivers
return a `BIGINT` as text.

## How it behaves

- Values are always sent as params, and names are quoted.
- A field that's left out on create gets the column's default in postgres. sqlite only does
  that if none of the rows have it, otherwise it's null.
- A null column comes back as a missing value.
- Lists match if any item does. Nulls sort first ascending, last descending.
- How text sorts is up to your database, in postgres that's the collation.
- Every call is one statement, there are no transactions around several.
- Select actions without an `fn` go to the adapter, and this one throws on them.

Services join through each other (`joins` in `select`), not in sql. If you need a real join,
call the adapter's `read` yourself. That goes around the services, so no controllers or hooks
run. Build the request with `QueryStatement` from `@bmoor/modeling` and pass
`{select: statement.getSelect(), where: statement.getWhere()}`. The columns of every model
end up in one row, so give the ones with the same name an `as`.

For another database with `RETURNING`, implement `SqlDialect`.
