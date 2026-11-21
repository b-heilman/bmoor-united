import {expect} from 'chai';

import {assignError, create, extendError} from './index.ts';

describe('@bmoor/error', function () {
	describe('create', function () {
		it('should generate an error', function () {
			const content = {
				response: 'ok',
				code: 'FOO_BAR',
				status: 200,
				context: {
					eins: 1,
				},
				protected: {
					zwei: 2,
				},
			};
			const err = create('foo-bar', content);
			const json = err.toJSON();

			expect(json.stack).to.deep.equal([content]);
		});
	});

	describe('extendError', function () {
		it('should allow you to define the stack', function () {
			const err = new Error('hello world');

			const content = {
				response: 'ok',
				code: 'FOO_BAR',
				status: 200,
				context: {
					eins: 1,
				},
				protected: {
					zwei: 2,
				},
			};
			const wrap = extendError(err, content);

			extendError(wrap, {
				code: 'FOO_BAR_2',
				context: {
					eins: 10,
				},
			});

			extendError(wrap, {
				code: 'FOO_BAR_3',
				status: 403,
			});

			const json = wrap.toJSON();

			expect(json.stack).to.deep.equal([
				content,
				{
					code: 'FOO_BAR_2',
					context: {
						eins: 10,
					},
				},
				{
					code: 'FOO_BAR_3',
					status: 403,
				},
			]);
		});
	});

	describe('assignError', function () {
		it('should allow for assign invocation variables', function () {
			const err = new Error('hello world');

			const content = {
				response: 'ok',
				code: 'FOO_BAR',
				status: 200,
				context: {
					eins: 1,
				},
				protected: {
					zwei: 2,
				},
			};
			const wrap = extendError(err, content);

			const info = {
				requestId: '123-456-789',
				method: 'POST:somethere/outthere',
				userId: 'brian_heilman',
			};
			assignError(wrap, info);

			const json = wrap.toJSON();

			expect(json).to.deep.include(info);
		});
	});
	describe('ContextualError', function () {
		it('should act like a real Error', function () {
			const err = create('boom', {
				code: 'FOO',
			});

			expect(err instanceof Error).to.equal(true);
			expect(err.message).to.equal('boom');
			expect(err.name).to.equal('ContextualError');
			expect(typeof err.stack).to.equal('string');
			expect(err.contexts).to.deep.equal([
				{
					code: 'FOO',
				},
			]);
		});
	});
});
