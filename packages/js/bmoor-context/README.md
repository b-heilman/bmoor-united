# @bmoor/context

The execution context for one call: its permissions, feature flags and variables, plus
the first error it hit.

## Where it fits

Depends on `@bmoor/error`. It is passed through every call in `@bmoor/compute`,
`@bmoor/graph`, `@bmoor/graph-compute`, `@bmoor/modeling` and
`@bmoor/modeling-services`, so a service can check permissions and flags without global
state.

## Usage

```ts
import {Context} from '@bmoor/context';

const ctx = new Context({
	permissions: ['user:read'],
	flags: {
		beta: true,
		theme: 'dark',
	},
	variables: {
		region: 'us-east',
	},
});

ctx.hasPermission('user:read'); // true
ctx.hasPermission('user:write'); // false
ctx.hasFlag('beta'); // true
ctx.getFlag('theme'); // 'dark'
ctx.getVariable('region'); // 'us-east'

try {
	// ... do the work
} catch (ex) {
	ctx.setError(ex, {code: 'BM_JOB_FAILED'});
}

ctx.setErrorInvocation({requestId: 'r-1', method: 'runJob'});
```
