import {expect} from 'chai';

import {
	BlockPattern,
	Compiler,
	RegexOpPattern,
	RegexValuePattern,
} from './index.ts';

export const results = describe('@bmoor/compiler', function () {
	describe('Compiler', function () {
		it('should work for a basic case', function () {
			const compiler = new Compiler({
				tokenizer: [
					new RegexValuePattern(/\d/, (v) => parseInt(v), 'number'),
					new RegexOpPattern(/\+/, (a, b) => a + b, 'number'),
				],
				reducer: [],
			});

			const fn = compiler.compile('12+34+56++78');
			expect(fn()).to.equal(180);
		});

		it('should work for a block instance', function () {
			const compiler = new Compiler({
				tokenizer: [
					new RegexValuePattern(/\d/, (v) => parseInt(v), 'number'),
					new RegexOpPattern(/\+/, (a, b) => a + b, 'number'),
					new BlockPattern('(', ')'),
				],
				reducer: [],
			});

			const fn = compiler.compile('12+34+(56++78)');
			expect(fn()).to.equal(180);
		});

		it('should work with priorities', function () {
			const compiler = new Compiler({
				tokenizer: [
					new RegexValuePattern(/\d/, (v) => parseInt(v), 'number'),
					new RegexOpPattern(/\+/, (a, b) => a + b, '4-number'),
					new RegexOpPattern(/\*/, (a, b) => a * b, '3-number'),
					new BlockPattern('(', ')'),
				],
				reducer: [],
			});

			const fn = compiler.compile('12+34*(56++78)');
			expect(fn()).to.equal(4568);
		});

		it('should work with a single digit at the start', function () {
			const compiler = new Compiler({
				tokenizer: [
					new RegexValuePattern(/\d/, (v) => parseInt(v), 'number'),
					new RegexOpPattern(/\+/, (a, b) => a + b, '4-number'),
					new RegexOpPattern(/\*/, (a, b) => a * b, '3-number'),
				],
				reducer: [],
			});

			const res = compiler.compile('1+2+3');
			expect(res()).to.equal(6);

			const res2 = compiler.compile('2+3*4');
			expect(res2()).to.equal(14);
		});

		it('should allow blocks to be compiled more than once', function () {
			const compiler = new Compiler({
				tokenizer: [
					new RegexValuePattern(/\d/, (v) => parseInt(v), 'number'),
					new RegexOpPattern(/\+/, (a, b) => a + b, '4-number'),
					new RegexOpPattern(/\*/, (a, b) => a * b, '3-number'),
					new BlockPattern('(', ')'),
				],
				reducer: [],
			});

			const res = compiler.compile('12+34*(56+78)');
			expect(res()).to.equal(4568);

			const res2 = compiler.compile('3*(4+1)');
			expect(res2()).to.equal(15);

			const res3 = compiler.compile('2*((1+2)*(3+4))');
			expect(res3()).to.equal(42);
		});
	});
});
