# @bmoor/adapter-memory

Keeps the rows of `@bmoor/modeling` services in memory. Use it for tests and local
development, or as the example to follow when writing your own adapter.

## Where it fits

Sits next to `@bmoor/modeling-services` in the data modeling family. It implements
`ServiceAdapterInterface` from `@bmoor/modeling` with that package's row helpers, and uses
`@bmoor/path`, `@bmoor/error` and `@bmoor/context`.

## Usage

```ts
import {MemoryAdapter} from '@bmoor/adapter-memory';
import {Service} from '@bmoor/modeling';

// optional starting rows, by model reference and in the model's storage shape
const adapter = new MemoryAdapter({
	author: [{id: 'a-1', name: 'Bob'}],
});

// one adapter can hold every model
const authors = new Service(authorModel, {adapter});
const posts = new Service(postModel, {adapter});

await authors.create(callCtx, [{id: 'a-2', name: 'Ann'}]);
await authors.select(callCtx, {sort: [{path: 'name', ascending: true}]});
// [{id: 'a-2', name: 'Ann'}, {id: 'a-1', name: 'Bob'}]
```

`adapter.getRows('author')` returns the stored rows themselves, to check what was written.

## How it behaves

- Rows are copied on the way in and out, so changing a result never changes what's stored.
- What a row has besides the model's fields stays stored, but doesn't come back.
- Filtering and sorting follow the row rules in the `@bmoor/modeling` README.
- An update merges the delta into the row, but a list in the delta replaces the whole list.
- Primary keys aren't checked: creating the same id twice stores two rows. It doesn't make
  ids either, use an `onCreate` hook for that.
- Select actions without an `fn` go to the adapter, and this one throws on them.
- `install` only adds an empty list for the model, you don't need it.
- Nothing is saved, the rows are gone when the process ends.
