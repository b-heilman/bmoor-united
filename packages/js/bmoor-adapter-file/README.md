# @bmoor/adapter-file

Stores the rows of `@bmoor/modeling` services in files, one per model: json, csv or parquet.
Good for data you want to commit, edit by hand or share, as long as it fits in memory.

## Where it fits

Sits next to `@bmoor/modeling-services` in the data modeling family. It loads a file into
`@bmoor/adapter-memory` and runs the request there, so filters, sorts and updates behave
the same as in that package. `@bmoor/adapter-s3` extends it to keep the files in s3.

## Usage

The file extension picks the loader:

```ts
import {FileAdapter, LocalStore} from '@bmoor/adapter-file';
import {Service} from '@bmoor/modeling';

// one adapter can hold every model
const adapter = new FileAdapter({
	store: new LocalStore('./data'),
	extension: 'json', // the default, writes ./data/author.json
	files: {
		post: 'all-posts.parquet', // for models with a file of their own
	},
});

const authors = new Service(authorModel, {adapter});

await authors.create(callCtx, [{id: 'a-1', name: 'Bob'}]);
```

`adapter.install(authorModel)` writes a file without rows, with the columns for csv and
parquet. If there's a file already, it's saved again the way the model is now: new columns are
added and values get their new type. Columns that aren't in the model anymore stay, in json
too. If a value doesn't fit its new type it throws and the file stays as it was. You don't need
`install` to run a service, any write does the same.

## Types

Values are forced to the field's type (its `storage` type if it has one) when a file is read
and before it's written. A value that can't be, like `abc` for a number, throws
`BM_MODELING_VALUE_TYPE` and nothing is written.

| Type | Takes |
| --- | --- |
| `string` | anything, `007` stays `007` |
| `number`, `float` | numbers, text with a number, dates |
| `int`, `timestamp_ms`, `timestamp_s` | the same, but only whole numbers that keep all their digits |
| `datetime` | dates, text with a date, numbers in ms |
| `boolean` | `true`, `false`, `1`, `0`, in any case |
| `json`, `object` | left alone |

`timestamp_ms` and `timestamp_s` are numbers at rest. A `datetime` is a timestamp column in parquet,
and iso text in json and csv. A
date written for humans (`2024-01-02`, or with a time, utc unless it says otherwise) or a
parquet date is read into any of them, and the next write saves it the model's way.

Types you added yourself are left alone, so give those a `storage` type from the table.

## Loaders

A loader turns the content of a file into rows and back. These come with the package:

- `json`: a list of rows in the storage shape, indented so commits are readable.
- `csv`: a column for each storage path (`info.title`). Lists and structured values are json
  inside their cell. An empty cell is a missing value, `""` is empty text.
- `parquet`: a typed column for each storage path. Lists and structured values are json
  columns, and a file that already has them nested keeps them nested.

Columns the model doesn't have are kept in the file and never returned, though parquet timestamps in them lose anything
smaller than a ms.

### Your own loader

Implement `LoaderInterface` and add it to `loaders` under its extension. That can be a new
one, a longer one like `csv.gz`, or one of the above to replace it. Compression is a loader
around another loader:

```ts
import {gunzipSync, gzipSync} from 'node:zlib';
import {CsvLoader, FileAdapter, LocalStore} from '@bmoor/adapter-file';

const csv = new CsvLoader();

const adapter = new FileAdapter({
	store: new LocalStore('./data'),
	extension: 'csv.gz',
	loaders: {
		'csv.gz': {
			async parse(content, fields) {
				return csv.parse(gunzipSync(content), fields);
			},
			async serialize(table, fields) {
				return gzipSync(await csv.serialize(table, fields));
			},
		},
	},
});
```

`parse` can return rows nested or flat by storage path, with any types: the adapter nests
them and forces the types after. If the file has more in it than the rows, return that as
`source` and `serialize` gets it back.

### Parquet compression

Parquet is compressed on the inside, so `ParquetLoader` takes the compression itself. Snappy
and uncompressed files work without any settings. For anything else give it the functions:

```ts
import {zstdCompressSync, zstdDecompressSync} from 'node:zlib'; // node 22.15 and up
import {FileAdapter, LocalStore, ParquetLoader} from '@bmoor/adapter-file';

const adapter = new FileAdapter({
	store: new LocalStore('./data'),
	extension: 'parquet',
	loaders: {
		parquet: new ParquetLoader({
			codec: 'ZSTD', // what to write with, SNAPPY by default
			compressors: {ZSTD: (input) => zstdCompressSync(input)},
			decompressors: {ZSTD: (input) => zstdDecompressSync(input)},
		}),
	},
});
```

A file is read with whatever codec it has, and always written with `codec`. So with only
`decompressors`, a zstd file is snappy after the next write. To read every codec, pass the
`compressors` of the `hyparquet-compressors` package as `decompressors`.

## Writing at the same time

Every write saves the whole file, but only if it's still the version that was read. If
another process got there first, the change is redone on the new content, `retries` times (5)
before it throws `BM_ADAPTER_FILE_CONFLICT`. Within one adapter changes wait their turn.

`LocalStore` holds a `.lock` file next to the data while it checks and saves. If a process
dies in that moment, the lock is ignored after 10 seconds. To keep files somewhere else,
implement `StoreInterface`.
