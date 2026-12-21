# @bmoor/compare

Small type checks: `isString`, `isNumber`, `isObject`, `isArray`, `isEmpty`, and so on.

## Where it fits

A foundation package with no dependencies. `@bmoor/object`, `@bmoor/path` and
`@bmoor/schema` use it for their type checks.

## Usage

```ts
import {isArrayLike, isEmpty, isObject, isString} from '@bmoor/compare';

isString('hi'); // true
isObject([]); // true, arrays are objects
isArrayLike('ab'); // false, strings don't count

isEmpty(''); // true
isEmpty([]); // true
isEmpty({}); // true
isEmpty(null); // true
isEmpty({a: 1}); // false
isEmpty(0); // false, numbers are never empty
```

Also exported: `isUndefined`, `isDefined`, `isNumber`, `isFunction`, `isBoolean` and
`isArray`.
