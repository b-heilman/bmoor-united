# @bmoor/path

Paths through nested objects and arrays, and mappings that move data from one shape to
another.

## Where it fits

Depends on `@bmoor/compiler` (to parse paths), `@bmoor/object` and `@bmoor/compare`.
`@bmoor/schema` uses it to read and write a field's value at its path, and
`@bmoor/modeling` uses it to map between the internal, external and storage shapes of a
model.

## Usage

```ts
import {Mapping, Path} from '@bmoor/path';

const path = new Path('teams[].name');
path.read({teams: [{name: 'KC'}, {name: 'BUF'}]}); // ['KC', 'BUF']

const target = {};
new Path('hello.world.friend').write(target, 20);
// {hello: {world: {friend: 20}}}

const mapping = new Mapping([
	{
		from: 'first',
		to: 'name.first',
	},
	{
		from: 'age',
		to: 'info.age',
		hook: (v) => parseInt(v),
	},
	{
		from: 'items[].id',
		to: 'ids[]',
	},
]);

mapping.transform({first: 'Bob', age: '42', items: [{id: 1}, {id: 2}]});
// {name: {first: 'Bob'}, info: {age: 42}, ids: [1, 2]}
```

Paths support dots, `[]` for arrays (nested as `[][]`), and quoted keys
(`hello["world"]`). `explode` builds an object from a flat map of paths, and
`implode` goes the other way.
