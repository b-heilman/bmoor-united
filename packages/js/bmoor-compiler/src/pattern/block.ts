import type {CompilerInterface} from '../compiler.interface.ts';
import {ExpressableUsages} from '../expressor/expressable.interface.ts';
import {Expressable} from '../expressor/expressable.ts';
import {Pattern} from '../tokenizer/pattern.ts';
import {TokenizerState} from '../tokenizer/state.ts';
import {Token} from '../tokenizer/token.ts';

export class BlockToken extends Token {
	static reference = 'block';

	toExpressable(compiler: CompilerInterface) {
		const fn = compiler.compile(this.content);

		return new Expressable(this, ExpressableUsages.value, fn);
	}
}

export class BlockPattern extends Pattern {
	begin: string;
	end: string;
	count: number;

	constructor(begin: string, end: string) {
		super();

		this.begin = begin;
		this.end = end;
		this.count = 1;
	}

	open(str: string, pos: number) {
		const compare = str.substring(pos - this.begin.length + 1, pos + 1);

		if (compare === this.begin) {
			// the pattern gets reused, so every new block starts its own count
			this.count = 1;

			return new TokenizerState(pos + 1);
		}

		return null;
	}

	close(str: string, pos: number) {
		if (str.substring(pos, pos + this.begin.length) === this.begin) {
			this.count++;
		} else if (str.substring(pos, pos + this.end.length) === this.end) {
			this.count--;

			if (this.count === 0) {
				return pos;
			}
		}

		return null;
	}

	toToken(base: string, state: TokenizerState) {
		return new BlockToken(
			base.substring(state.begin, state.end + 1),
			state,
		);
	}
}
