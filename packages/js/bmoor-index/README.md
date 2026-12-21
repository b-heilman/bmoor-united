# @bmoor/index

Index structures: `CollectionMap` groups items by tag, and `OrderedMap` is a map that
knows the order of its keys.

## Where it fits

A foundation package with no dependencies. `@bmoor/compute` and `@bmoor/graph-compute`
use `OrderedMap` to keep intervals in order, so they can look back or ahead from any
point in time.

## Usage

```ts
import {CollectionMap, OrderedMap} from '@bmoor/index';

const byTag = new CollectionMap<string, string>();
byTag.add(['qb', 'offense'], 'mahomes');
byTag.add(['offense'], 'kelce');

byTag.get('offense'); // ['mahomes', 'kelce']
byTag.keys(); // ['qb', 'offense']

// keys are ordered by insertion, or by setTagOrder
const weeks = new OrderedMap<number, string>();
weeks.set(1, 'a');
weeks.set(2, 'b');
weeks.set(3, 'c');
weeks.set(4, 'd');

weeks.getNextTag(1); // 2
weeks.getPrevTag(3); // 2
weeks.getTagsBetween(2, 4); // [2, 3, 4]
weeks.getTagOffset(1, 2); // 3
weeks.getBetween(1, 2); // Map {1 => 'a', 2 => 'b'}
```
