import {expect} from 'chai';

import {S3Store} from './store.ts';

describe('@bmoor/adapter-s3 :: S3Store', function () {
	const content = new TextEncoder().encode('one');

	let calls;
	let error;
	let store: S3Store;

	beforeEach(function () {
		calls = [];
		error = null;
		store = new S3Store({
			bucket: 'my-bucket',
			prefix: 'data/',
			client: {
				async getObject(input) {
					calls.push(input);

					if (error) {
						throw error;
					}

					return {
						ETag: '"v-1"',
						Body: {
							async transformToByteArray() {
								return content;
							},
						},
					};
				},
				async putObject(input) {
					calls.push(input);

					if (error) {
						throw error;
					}

					return {};
				},
			},
		});
	});

	describe('::read', function () {
		it('should return the content and its etag', async function () {
			const res = await store.read('post.json');

			expect(res).to.deep.equal({
				content,
				version: '"v-1"',
			});
			expect(calls).to.deep.equal([
				{
					Bucket: 'my-bucket',
					Key: 'data/post.json',
				},
			]);
		});

		it('should return null without a file', async function () {
			error = {
				name: 'NoSuchKey',
			};

			const res = await store.read('post.json');

			expect(res).to.equal(null);
		});

		it('should pass on other errors', async function () {
			error = {
				name: 'NoSuchBucket',
			};

			let failed = false;
			try {
				await store.read('post.json');
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});
	});

	describe('::write', function () {
		it('should write on the condition of the version', async function () {
			const res = [
				await store.write('post.json', content, null),
				await store.write('post.json', content, '"v-1"'),
			];

			expect(res).to.deep.equal([true, true]);
			expect(calls).to.deep.equal([
				{
					Bucket: 'my-bucket',
					Key: 'data/post.json',
					Body: content,
					IfNoneMatch: '*',
				},
				{
					Bucket: 'my-bucket',
					Key: 'data/post.json',
					Body: content,
					IfMatch: '"v-1"',
				},
			]);
		});

		it('should return false when the condition fails', async function () {
			const res = [];

			for (const httpStatusCode of [404, 409, 412]) {
				error = {
					$metadata: {
						httpStatusCode,
					},
				};

				res.push(await store.write('post.json', content, '"v-1"'));
			}

			expect(res).to.deep.equal([false, false, false]);
		});

		it('should pass on other errors', async function () {
			error = {
				$metadata: {
					httpStatusCode: 403,
				},
			};

			let failed = false;
			try {
				await store.write('post.json', content, '"v-1"');
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});
	});
});
