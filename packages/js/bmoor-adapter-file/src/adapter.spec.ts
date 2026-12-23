import {expect} from 'chai';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gunzipSync, gzipSync} from 'node:zlib';

import {Context} from '@bmoor/context';
import {
	Model,
	ModelContext,
	Service,
	converter,
	hooks,
} from '@bmoor/modeling';

import {FileAdapter} from './adapter.ts';
import type {LoaderInterface} from './loader.interface.ts';
import {CsvLoader} from './loader/csv.ts';
import {LocalStore} from './store/local.ts';

describe('@bmoor/adapter-file', function () {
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
			tagName: {
				type: 'string',
			},
		},
		structure: [
			{
				path: 'id',
				ref: 'id',
			},
			{
				path: 'views',
				ref: 'views',
			},
			{
				path: 'tags[].name',
				ref: 'tagName',
			},
		],
		storage: [
			{
				path: 'key',
				ref: 'id',
			},
			{
				path: 'info.views',
				ref: 'views',
			},
			{
				path: 'labels[].text',
				ref: 'tagName',
			},
		],
	});

	let root: string;
	let store: LocalStore;

	beforeEach(async function () {
		root = await mkdtemp(join(tmpdir(), 'adapter-file-'));
		store = new LocalStore(root);
	});

	afterEach(async function () {
		await rm(root, {
			recursive: true,
		});
	});

	for (const extension of ['json', 'csv', 'parquet']) {
		describe('with ' + extension, function () {
			let service: Service;

			beforeEach(async function () {
				service = new Service(model, {
					adapter: new FileAdapter({
						store,
						extension,
					}),
				});

				await service.create(ctx, [
					{
						id: '1',
						views: 5,
						tags: [
							{
								name: 'red',
							},
							{
								name: 'blue',
							},
						],
					},
					{
						id: '2',
						views: 20,
						tags: [],
					},
				]);
			});

			it('should read what another adapter wrote', async function () {
				const other = new Service(model, {
					adapter: new FileAdapter({
						store,
						extension,
					}),
				});

				const res = await other.read(ctx, {
					id: '1',
				});

				expect(res).to.deep.equal([
					{
						id: '1',
						views: 5,
						tags: [
							{
								name: 'red',
							},
							{
								name: 'blue',
							},
						],
					},
				]);
			});

			it('should filter and sort', async function () {
				const res = await service.select(ctx, {
					where: {
						conditions: [
							{
								path: 'views',
								operator: 'gte',
								value: 5,
							},
						],
					},
					sort: [
						{
							path: 'views',
							ascending: false,
						},
					],
				});

				expect(res.map((datum) => datum.id)).to.deep.equal(['2', '1']);
			});

			it('should save every change made at once', async function () {
				await service.update(ctx, [
					{
						ref: {
							id: '1',
						},
						delta: {
							views: 6,
						},
					},
					{
						ref: {
							id: '2',
						},
						delta: {
							views: 21,
						},
					},
				]);

				const res = await service.select(ctx, {});

				expect(res.map((datum) => datum.views)).to.deep.equal([6, 21]);
			});

			it('should delete rows', async function () {
				await service.delete(ctx, [
					{
						id: '1',
					},
				]);

				const res = await service.select(ctx, {});

				expect(res.map((datum) => datum.id)).to.deep.equal(['2']);
			});
		});
	}

	describe('::read', function () {
		it('should return nothing without a file', async function () {
			const service = new Service(model, {
				adapter: new FileAdapter({
					store,
				}),
			});

			const res = await service.select(ctx, {});

			expect(res).to.deep.equal([]);
		});
	});

	describe('::getPath', function () {
		it('should pick the loader by the file extension', async function () {
			const service = new Service(model, {
				adapter: new FileAdapter({
					store,
					files: {
						post: 'all-posts.CSV',
					},
				}),
			});

			await service.create(ctx, [
				{
					id: '007',
					views: 5,
				},
			]);

			const res = await store.read('all-posts.CSV');

			expect(new TextDecoder().decode(res.content)).to.equal(
				'key,info.views,labels[].text\n007,5,\n',
			);
		});

		it('should use a custom loader', async function () {
			const csv = new CsvLoader();
			const loader: LoaderInterface = {
				async parse(content, fields) {
					return csv.parse(gunzipSync(content), fields);
				},
				async serialize(table, fields) {
					return gzipSync(await csv.serialize(table, fields));
				},
			};
			const service = new Service(model, {
				adapter: new FileAdapter({
					store,
					extension: 'csv.gz',
					loaders: {
						'csv.gz': loader,
					},
				}),
			});

			await service.create(ctx, [
				{
					id: '007',
					views: 5,
				},
			]);

			const file = await store.read('post.csv.gz');

			expect(gunzipSync(file.content).toString()).to.equal(
				'key,info.views,labels[].text\n007,5,\n',
			);

			const res = await service.select(ctx, {});

			expect(res).to.deep.equal([
				{
					id: '007',
					views: 5,
				},
			]);
		});

		it('should fail on an extension it does not know', async function () {
			const service = new Service(model, {
				adapter: new FileAdapter({
					store,
					extension: 'xml',
				}),
			});

			let failed = false;
			try {
				await service.select(ctx, {});
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});
	});

	describe('::change', function () {
		it('should keep what another process wrote in between', async function () {
			const other = new Service(model, {
				adapter: new FileAdapter({
					store,
				}),
			});

			let writes = 0;
			const service = new Service(model, {
				adapter: new FileAdapter({
					store: {
						read(path) {
							return store.read(path);
						},
						async write(path, content, version) {
							writes++;

							if (writes === 1) {
								await other.create(ctx, [
									{
										id: 'other',
									},
								]);
							}

							return store.write(path, content, version);
						},
					},
				}),
			});

			await service.create(ctx, [
				{
					id: 'mine',
				},
			]);

			const res = await service.select(ctx, {});

			expect(res.map((datum) => datum.id)).to.deep.equal([
				'other',
				'mine',
			]);
			expect(writes).to.equal(2);
		});

		it('should give up after its retries, and not block the next change', async function () {
			let writes = 0;
			const service = new Service(model, {
				adapter: new FileAdapter({
					retries: 2,
					store: {
						async read() {
							return null;
						},
						async write() {
							writes++;

							return writes > 3;
						},
					},
				}),
			});
			const content = [
				{
					id: 'a',
				},
			];

			let failed = false;
			try {
				await service.create(ctx, content);
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
			expect(writes).to.equal(3);

			const res = await service.create(ctx, content);

			expect(res).to.deep.equal(content);
		});

		it('should not write when nothing changed', async function () {
			let writes = 0;
			const service = new Service(model, {
				adapter: new FileAdapter({
					store: {
						async read() {
							return null;
						},
						async write() {
							writes++;

							return true;
						},
					},
				}),
			});

			await service.delete(ctx, [
				{
					id: 'a',
				},
			]);

			expect(writes).to.equal(0);
		});
	});
});
