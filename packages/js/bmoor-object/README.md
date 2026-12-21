# @bmoor/object

Read, write, flatten and merge plain objects using dot paths.

## Where it fits

Depends on `@bmoor/compare` and `@bmoor/error`. It is the object toolkit for the rest of
the repo: `@bmoor/config` stores its settings flattened with `implode`, and
`@bmoor/path`, `@bmoor/schema`, `@bmoor/string`, `@bmoor/graph` and `@bmoor/modeling`
all read values with it.

## Usage

```ts
import {del, equals, explode, get, implode, keys, makeGetter, merge, set} from '@bmoor/object';

const obj = {};
set(obj, 'user.address.city', 'Chicago');
// {user: {address: {city: 'Chicago'}}}

get(obj, 'user.address.city'); // 'Chicago'
makeGetter('user.address')(obj); // {city: 'Chicago'}
del(obj, 'user.address.city'); // returns 'Chicago'

implode({user: {name: 'Bob', age: 3}}); // {'user.name': 'Bob', 'user.age': 3}
explode({'user.name': 'Bob', 'user.age': 3}); // {user: {name: 'Bob', age: 3}}
keys({a: {b: 1}, c: 2}); // ['a.b', 'c']

merge({a: {b: 1, c: 2}}, {a: {c: 3}, d: 4}); // {a: {b: 1, c: 3}, d: 4}
equals({a: 1, b: [1, 2]}, {b: [1, 2], a: 1}, true); // true (pass true for a deep check)
```

`set`, `merge` and `explode` skip `__proto__`, `constructor` and `prototype` keys.
`implode` throws on arrays.
