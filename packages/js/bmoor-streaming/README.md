# @bmoor/streaming

Node stream transforms: batch items, run async work with limited concurrency, and
stream JSON out.

## Where it fits

No runtime dependencies (it uses `@bmoor/timing` in its tests). Use it to push large
data sets through the other libraries without loading everything at once.

## Usage

```ts
import {Readable} from 'node:stream';

import {batch, parallel, promisefy, stringify} from '@bmoor/streaming';

// group items into arrays of 2
await promisefy(Readable.from([1, 2, 3, 4, 5]).pipe(batch(2)));
// [[1, 2], [3, 4], [5]]

// run at most 2 at a time, null results are dropped
await promisefy(
	Readable.from([1, 2, 3]).pipe(
		parallel(async (n) => {
			return n * 10;
		}, 2),
	),
);
// [10, 20, 30]

// stream an object out as JSON
stringify({rows: [1, 2, 3]}).pipe(process.stdout);
```

`promisefy` collects a stream into an array.
