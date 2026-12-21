# @bmoor/config

Layered configuration: define the defaults once, then override only what changes.

## Where it fits

Depends on `@bmoor/error` and `@bmoor/object`. Settings are stored flattened by dot
path (`implode`), so an override replaces single keys rather than whole branches.
`@bmoor/logging` uses it for its defaults.

## Usage

```ts
import {ConfigObject, create} from '@bmoor/config';

const base = create({
	db: {
		host: 'localhost',
		port: 5432,
	},
	retries: 3,
});

const prod = base.override({
	db: {
		host: 'db.prod',
	},
});

prod.get('db.host'); // 'db.prod'
prod.get('db.port'); // 5432, from the defaults
base.get('db.host'); // 'localhost', the original is untouched
```

Wrap a value in `ConfigObject` to keep it whole, so it is replaced as one value instead
of being split into paths:

```ts
const cfg = create({
	auth: new ConfigObject({
		user: 'a',
		pass: 'b',
	}),
});

cfg.get('auth'); // {user: 'a', pass: 'b'}
```
