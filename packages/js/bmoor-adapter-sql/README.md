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

You make the tables. There's a column for each field, named by its storage path, so quote
the ones with a dot or brackets: `"info.title"`, `"tags[].name"`.

| Type | postgres | sqlite |
| --- | --- | --- |
| `string` | `TEXT` | `TEXT` |
| `number`, `float` | `DOUBLE PRECISION` | `REAL` |
| `int`, and dates | `BIGINT` | `INTEGER` |
| `boolean` | `BOOLEAN` | `INTEGER` |
| `json`, `object`, and lists | `JSONB` | `TEXT` |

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
