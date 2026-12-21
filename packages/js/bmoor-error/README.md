# @bmoor/error

Errors that carry structured context: a code, an HTTP status, data for debugging, and
the request they happened in.

## Where it fits

A foundation package with no dependencies. Every library in the repo throws through
`create`, and `@bmoor/context` and `@bmoor/logging` know how to collect and report these
errors.

## Usage

Keep the message static and put the details in `context`:

```ts
import {assignError, create, extendError, wrapError} from '@bmoor/error';

const err = create('user not found', {
	code: 'BM_USER_NOT_FOUND',
	status: 404,
	context: {userId: 12},
});

// attach the request it happened in
assignError(err, {requestId: 'r-1', method: 'getUser'});

// add more context as the error moves up the stack
extendError(err, {code: 'BM_PROFILE_LOAD'});

err.toJSON();
// {message, stackTrace, requestId, method, stack: [{code: 'BM_USER_NOT_FOUND', ...}, ...]}
```

`wrapError(ex)` turns any `Error` into a `ContextualError`, and returns one that is
already wrapped unchanged.
