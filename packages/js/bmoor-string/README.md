# @bmoor/string

Case conversion, fixed-width formatting, and printing arrays of objects as tables.

## Where it fits

Depends on `@bmoor/object`. `@bmoor/schema` uses the case helpers to name the types it
generates, and `prettyArray` is handy for printing data from the compute and graph
packages.

## Usage

```ts
import {format, prettyArray, toCamelCase, toKebabCase, toProperCase} from '@bmoor/string';

toCamelCase('user-account_id'); // 'userAccountId'
toKebabCase('userAccountId'); // 'user-account-id'
toProperCase('user account'); // 'UserAccount'

format(3.14159, {type: 'number', precision: 2, length: 8, align: 'right'}); // '    3.14'
format('hi', {length: 5}); // 'hi   '

prettyArray(
	[
		{name: 'Bob', score: 12.345},
		{name: 'Alice', score: 9},
	],
	{
		columns: {
			name: {length: 6},
			score: {type: 'number', precision: 1, length: 6, align: 'right'},
		},
	},
);
// h:	name  , score
// 0:	Bob   ,  12.3
// 1:	Alice ,   9.0
```
