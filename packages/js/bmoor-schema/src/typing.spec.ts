import {expect} from 'chai';

import type {ContextualError} from '@bmoor/error';

import type {TypingAlias} from './typing.interface.ts';
import {Typing, types} from './typing.ts';

interface ExtendedTypingAlias extends TypingAlias {
	junk: string;
}

describe('bmoor-schema :: typing', function () {
	beforeEach(function () {});

	describe('external', function () {
		function makeType(external: string) {
			return {
				alias: {
					json: 'string',
					typescript: 'Junk',
					python: 'Junk',
					external,
				},
			};
		}

		function getCode(fn: () => void): string {
			let rtn = null;

			try {
				fn();
			} catch (ex) {
				rtn = (<ContextualError>ex).contexts[0].code;
			}

			return rtn;
		}

		it('should only take json types', function () {
			const typing = types.clone();
			const res = [
				getCode(() => typing.addType('good', makeType('string'))),
				getCode(() => typing.addType('bad', makeType('datetime'))),
				getCode(() =>
					typing.define({
						bad: makeType('unknown'),
					}),
				),
				getCode(
					() =>
						new Typing({
							bad: makeType('bad'),
						}),
				),
			];

			expect(res).to.deep.equal([
				null,
				'BM_SCHEMA_TYPE_EXTERNAL',
				'BM_SCHEMA_TYPE_EXTERNAL',
				'BM_SCHEMA_TYPE_EXTERNAL',
			]);
			expect(typing.getType('good').alias.external).to.equal('string');
			expect(typing.getType('bad')).to.equal(null);
		});
	});

	describe('::addValidation', function () {
		it('should only change its own typing', function () {
			const typing = types.clone();

			typing.addValidation('json', 'one');
			typing.addValidation('json', 'two');
			typing.removeValidation('json', 'one');

			const res = typing.getType('json').validations;

			expect(res).to.deep.equal(['two']);
			expect(types.getType('json').validations).to.deep.equal([]);
		});
	});

	describe('extending', function () {
		it('should work', function () {
			const subtypes = types.extend<ExtendedTypingAlias>({
				string: {
					junk: '--junk--',
				},
			});

			expect('junk' in types.getType('string').alias).to.equal(false);

			expect(subtypes.getType('string').alias.junk).to.equal('--junk--');
		});
	});
});
