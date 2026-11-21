import {expect} from 'chai';

import {create} from '@bmoor/error';

import {Context} from './index.ts';

export const results = describe('@bmoor/context', function () {
	describe('context', function () {
		it('should work', function () {
			const ctx = new Context({permissions: []});

			expect(ctx.hasPermission('foo')).to.equal(false);
		});
	});
	describe('::hasPermission', function () {
		it('should work without permissions defined', function () {
			const ctx = new Context({});

			expect(ctx.hasPermission('foo')).to.equal(false);
		});
	});

	describe('::getVariable', function () {
		it('should return falsy values as they were set', function () {
			const ctx = new Context({
				variables: {
					port: 0,
					debug: false,
					name: '',
				},
			});

			expect(ctx.getVariable('port')).to.equal(0);
			expect(ctx.getVariable('debug')).to.equal(false);
			expect(ctx.getVariable('name')).to.equal('');
			expect(ctx.getVariable('missing')).to.equal(null);
		});
	});

	describe('::setError', function () {
		it('should replace a stub error with the real one', function () {
			const ctx = new Context({});

			ctx.addErrorContext({
				code: 'FIRST',
			});
			ctx.setErrorInvocation({
				requestId: 'r-1',
				method: 'get',
			});
			ctx.setError(new Error('real'), {
				code: 'SECOND',
			});

			expect(ctx.error.message).to.equal('real');
			expect(ctx.error.contexts.map((c) => c.code)).to.deep.equal([
				'FIRST',
				'SECOND',
			]);
			expect(ctx.error.invocation).to.deep.equal({
				requestId: 'r-1',
				method: 'get',
			});
		});

		it('should keep the first real error', function () {
			const ctx = new Context({});

			ctx.setError(new Error('first'));
			ctx.setError(new Error('second'));

			expect(ctx.error.message).to.equal('first');
		});

		it('should not double wrap a ContextualError', function () {
			const ctx = new Context({});
			const err = create('boom', {
				code: 'FOO',
			});

			ctx.setError(err);

			expect(ctx.error).to.equal(err);
		});
	});
});
