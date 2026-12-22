import {
	Compiler,
	ExecutableFunction,
	Expressable,
	ExpressorModes,
} from '@bmoor/compiler';

import {reduceExpressables} from './operands.ts';
import type {ParserSettings} from './parser.interface.ts';
import {ParserModes} from './parser.interface.ts';
import {BracketPattern} from './pattern/bracket.ts';
import {DotPattern} from './pattern/dot.ts';
import {RTN_VALUE} from './token/accessor.ts';

export type ReaderFunction = ExecutableFunction;
export type WriterFunction = ExecutableFunction;

// eslint-disable-next-line  @typescript-eslint/no-explicit-any
export type PathContent = any;

type ArrayOperations = {
	ops: Expressable[];
	array: Expressable;
};

function createArrayReader(cur: ArrayOperations): ReaderFunction {
	return function (obj): PathContent {
		let rtn = obj;
		for (let i = 0, c = cur.ops.length; i < c; i++) {
			const val = cur.ops[i].eval(rtn);

			if (val === undefined) {
				rtn = undefined;
				i = c;
			} else {
				rtn = val;
			}
		}

		if (rtn == undefined) {
			return rtn;
		} else if (cur.array) {
			return cur.array.eval(rtn);
		} else {
			return rtn;
		}
	};
}

function readArray(arr, [fn, ...rest]: ReaderFunction[]) {
	if (rest.length) {
		const rtn = [];
		for (let i = 0, c = arr.length; i < c; i++) {
			const datum = arr[i];
			const val = fn(datum);

			if (val == undefined) {
				rtn.push(val);
			} else {
				rtn.push(readArray(val, rest));
			}
		}

		return rtn;
	} else {
		return arr.map(fn);
	}
}

export function createReader(ops: Expressable[]): ReaderFunction {
	const chunks = reduceExpressables(ops);

	if (chunks.length > 1) {
		const [first, ...fns]: ReaderFunction[] =
			chunks.map(createArrayReader);

		return function (obj) {
			const arr = first(obj);

			if (arr == undefined) {
				return arr;
			} else {
				return readArray(arr, fns);
			}
		};
	} else {
		return createArrayReader(chunks[0]);
	}
}

function createArrayWriter(
	cur: ArrayOperations,
	final: boolean, //
	object = true, // object || array
): WriterFunction {
	const setter = cur.ops.length ? cur.ops.pop() : null;

	return function (obj, value: PathContent) {
		if (value === undefined) {
			return undefined;
		}

		const root = cur.ops.reduce((agg, exp) => exp.eval(agg), obj);

		if (cur.array) {
			let existing = setter ? setter.eval(root, RTN_VALUE) : root;
			if (final) {
				// if final, we are dealing with leaves
				if (existing) {
					existing.splice(0, value.length, ...value);
				} else {
					existing = value;
				}
			} else {
				if (!existing) {
					existing = [];
				}

				for (let i = 0, c = value.length; i < c; i++) {
					if (!existing[i]) {
						existing[i] = object ? {} : [];
					}
				}
			}

			if (setter) {
				setter.eval(root, existing);
			}

			return existing;
		} else if (setter) {
			setter.eval(root, value);

			return value;
		} else {
			throw new Error('well this is no good');
		}
	};
}

function writeArray<T = unknown>(
	obj: T,
	arr: PathContent[],
	rest: WriterFunction[],
): T {
	const remaining = rest.slice(0);
	const fn = remaining.shift();

	for (let i = 0, c = arr.length; i < c; i++) {
		const value = arr[i];
		const tgt = obj[i];

		if (remaining.length) {
			writeArray(fn(tgt, value), value, remaining);
		} else {
			fn(tgt, value);
		}
	}

	return obj;
}

export function createWriter(ops: Expressable[]): WriterFunction {
	const chunks = reduceExpressables(ops);

	if (chunks.length > 1) {
		const [first, ...fns]: WriterFunction[] = chunks.map(
			(op, pos, arr) => {
				const final = arr.length - 1;

				// null > 0 === false ... it won't matter because final will be true
				return createArrayWriter(
					op,
					pos === final,
					arr[pos + 1]?.ops.length > 0,
				);
			},
		);

		return function (obj, value: PathContent[]) {
			if (value == undefined) {
				// same as the single writer, nothing to write
				return undefined;
			} else {
				return writeArray(first(obj, value), value, fns);
			}
		};
	} else {
		return createArrayWriter(chunks[0], true);
	}
}

export class Parser extends Compiler {
	constructor() {
		super({
			tokenizer: [new DotPattern(), new BracketPattern()],
			reducer: [],
		});
	}

	express(
		str: string,
		settings: ParserSettings = {mode: ParserModes.read},
	): Expressable[] {
		return this.expressor.express(
			this.parse(str),
			ExpressorModes.infix,
			settings,
		);
	}

	compile(
		str: string,
		mode: ParserModes = ParserModes.read,
	): ReaderFunction | WriterFunction {
		const ops: Expressable[] = this.express(str, {mode});

		return mode === ParserModes.read
			? createReader(ops)
			: createWriter(ops);
	}

	getReader(str: string): ReaderFunction {
		return this.compile(str, ParserModes.read);
	}

	getWriter(str: string): WriterFunction {
		return this.compile(str, ParserModes.write);
	}
}

export const parser = new Parser();
