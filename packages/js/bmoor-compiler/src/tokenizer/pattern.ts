import {TokenizerState} from './state.ts';
import {Token} from './token.ts';

export abstract class Pattern {
	abstract open(string, number): TokenizerState;
	abstract close(string, number, TokenizerState): number;
	abstract toToken(string, TokenizerState): Token;

	match(str: string, pos: number): Token {
		const state = this.open(str, pos);

		if (state) {
			let end = null;
			let pos = state.begin;

			// close can land on 0, so only null means still open
			do {
				pos++;

				end = this.close(str, pos, state);
			} while (end === null && pos < str.length);

			if (end === null) {
				end = this.close(str, str.length, state);
			}

			if (end !== null) {
				state.setEnd(end);

				const token = this.toToken(str, state);

				return token;
			} else {
				// TODO: error
				throw new Error('unclosed pattern: ' + this.getReference());
			}
		} else {
			return null;
		}
	}

	getReference() {
		return this.constructor.name;
	}
}
