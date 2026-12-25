import {expect} from 'chai';

import {Context} from '@bmoor/context';
import {
	Model,
	ModelContext,
	Service,
	converter,
	hooks,
} from '@bmoor/modeling';

import {S3Adapter} from './adapter.ts';

describe('@bmoor/adapter-s3', function () {
	// services want getEnv too, which a plain context doesn't have
	const ctx = Object.assign(new Context({}), {
		getEnv() {
			return null;
		},
	});
	const model = new Model(new ModelContext(hooks, converter), {
		reference: 'post',
		info: {
			id: {
				type: 'string',
				primary: true,
			},
			views: {
				type: 'number',
			},
		},
		structure: {
			id: 'id',
			views: 'views',
		},
	});

	// just enough of s3: etags, and writes that only work on a match
	let files: Map<string, {body: Uint8Array; etag: string}>;
	let service: Service;

	beforeEach(function () {
		let version = 0;

		files = new Map();
		service = new Service(model, {
			adapter: new S3Adapter({
				bucket: 'my-bucket',
				prefix: 'data/',
				extension: 'csv',
				client: {
					async getObject(input) {
						const file = files.get(input.Key);

						if (file) {
							return {
								ETag: file.etag,
								Body: {
									async transformToByteArray() {
										return file.body;
									},
								},
							};
						} else {
							throw {
								name: 'NoSuchKey',
							};
						}
					},
					async putObject(input) {
						const file = files.get(input.Key);

						if (file ? file.etag !== input.IfMatch : input.IfMatch) {
							throw {
								$metadata: {
									httpStatusCode: 412,
								},
							};
						}

						version++;
						files.set(input.Key, {
							body: input.Body,
							etag: `"v-${version}"`,
						});
					},
				},
			}),
		});
	});

	it('should run a service on files in the bucket', async function () {
		await service.create(ctx, [
			{
				id: '1',
				views: 5,
			},
			{
				id: '2',
				views: 10,
			},
		]);
		await service.update(ctx, [
			{
				ref: {
					id: '1',
				},
				delta: {
					views: 6,
				},
			},
		]);

		const res = await service.select(ctx, {});

		expect(res).to.deep.equal([
			{
				id: '1',
				views: 6,
			},
			{
				id: '2',
				views: 10,
			},
		]);
		expect(
			new TextDecoder().decode(files.get('data/post.csv').body),
		).to.equal('id,views\n1,6\n2,10\n');
	});

	it('should install a file once', async function () {
		await service.settings.adapter.install(model);
		await service.create(ctx, [
			{
				id: '1',
			},
		]);
		await service.settings.adapter.install(model);

		const res = await service.select(ctx, {});

		expect(res).to.deep.equal([
			{
				id: '1',
			},
		]);
	});
});
