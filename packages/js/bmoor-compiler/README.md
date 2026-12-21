# @bmoor/compiler

A tokenizer and expression compiler: describe the tokens of a small language, and
compile strings in that language into functions you can call.

## Where it fits

A foundation package with no dependencies. `@bmoor/path` uses it to parse paths like
`foo[].bar["baz"]`, and `@bmoor/modeling` builds on that.

## Usage

Patterns turn characters into tokens. Operators carry a priority (`'3-number'` runs
before `'4-number'`), and `BlockPattern` handles grouping.

```ts
import {BlockPattern, Compiler, RegexOpPattern, RegexValuePattern} from '@bmoor/compiler';

const compiler = new Compiler({
	tokenizer: [
		new RegexValuePattern(/\d/, (v) => parseInt(v), 'number'),
		new RegexOpPattern(/\+/, (a, b) => a + b, '4-number'),
		new RegexOpPattern(/\*/, (a, b) => a * b, '3-number'),
		new BlockPattern('(', ')'),
	],
	reducer: [],
});

const fn = compiler.compile('10+20*(30+40)');
fn(); // 1410
```

`compiler.parse(str)` returns the tokens without building the function.
