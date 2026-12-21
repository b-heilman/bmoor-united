# @bmoor/logging

Level-based logging with a writer you supply, built to report `@bmoor/error` errors.

## Where it fits

Depends on `@bmoor/config` (for its defaults) and `@bmoor/error`. `report` unwraps a
`ContextualError`, so the writer gets the message, the error and the request it
happened in.

## Usage

```ts
import {create} from '@bmoor/error';
import {INFO, Logging, VERBOSE} from '@bmoor/logging';

const logging = new Logging({
	level: INFO,
	write: async (type, info) => {
		console.log(type, info.message, info.invocation);
	},
});

await logging.comment('server started'); // written, INFO is at the level
await logging.log({message: 'too chatty'}, VERBOSE); // skipped, below INFO

await logging.report(
	create('user not found', {
		code: 'BM_USER_NOT_FOUND',
	}),
); // written at ERROR
```

The levels from quietest to loudest are `SILENT`, `ERROR`, `WARN`, `INFO` and `VERBOSE`.
The default is `ERROR`.
