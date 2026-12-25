import {expect} from 'chai';

import {Context} from '@bmoor/context';
import {
	Model,
	ModelContext,
	Service,
	converter,
	hooks,
} from '@bmoor/modeling';

import {MemoryAdapter} from './adapter.ts';

describe('@bmoor/adapter-memory', function () {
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
			title: {
				type: 'string',
			},
			views: {
				type: 'number',
			},
			tagName: {
				type: 'string',
			},
			extra: {
				type: 'json',
			},
		},
		structure: [
			{
				path: 'id',
				ref: 'id',
			},
			{
				path: 'title',
				ref: 'title',
			},
			{
				path: 'views',
				ref: 'views',
			},
			{
				path: 'tags[].name',
				ref: 'tagName',
			},
			{
				path: 'extra',
				ref: 'extra',
			},
		],
		storage: [
			{
				path: 'key',
				ref: 'id',
			},
			{
				path: 'info.title',
				ref: 'title',
			},
			{
				path: 'info.views',
				ref: 'views',
			},
			{
				path: 'labels[].text',
				ref: 'tagName',
			},
			{
				path: 'extra',
				ref: 'extra',
			},
		],
	});

	let adapter: MemoryAdapter;
	let service: Service;

	beforeEach(function () {
		adapter = new MemoryAdapter({
			post: [
				{
					key: 'p-1',
					info: {
						title: 'one',
						views: 5,
					},
					labels: [
						{
							text: 'red',
						},
						{
							text: 'blue',
						},
					],
				},
				{
					key: 'p-2',
					info: {
						title: 'two',
						views: 20,
					},
					labels: [],
				},
				{
					key: 'p-3',
					info: {
						title: 'three',
						views: 10,
					},
					labels: [
						{
							text: 'blue',
						},
					],
				},
			],
		});
		service = new Service(model, {
			adapter,
		});
	});

	describe('::constructor', function () {
		it('should not share rows with the seed', async function () {
			const seed = {
				post: [
					{
						key: 'p-1',
						info: {
							title: 'one',
						},
					},
				],
			};
			const seeded = new Service(model, {
				adapter: new MemoryAdapter(seed),
			});

			seed.post[0].info.title = 'changed';

			const res = await seeded.read(ctx, {
				id: 'p-1',
			});

			expect(res[0].title).to.equal('one');
		});
	});

	describe('::install', function () {
		it('should keep the rows that are there', async function () {
			const adapter = new MemoryAdapter({
				[model.getReference()]: [
					{
						id: 'a',
					},
				],
			});

			await adapter.install(model);

			const res = adapter.getRows(model.getReference());

			expect(res.length).to.equal(1);
		});
	});

	describe('::create', function () {
		it('should store rows in the storage shape', async function () {
			const res = await service.create(ctx, [
				{
					id: 'p-4',
					title: 'four',
					views: 1,
					tags: [
						{
							name: 'green',
						},
					],
				},
			]);

			expect(res).to.deep.equal([
				{
					id: 'p-4',
					title: 'four',
					views: 1,
					tags: [
						{
							name: 'green',
						},
					],
				},
			]);

			expect(adapter.getRows('post')[3]).to.deep.equal({
				key: 'p-4',
				info: {
					title: 'four',
					views: 1,
				},
				labels: [
					{
						text: 'green',
					},
				],
			});
		});

		it('should not share objects with what was passed in', async function () {
			const extra = {
				color: 'red',
			};

			const created = await service.create(ctx, [
				{
					id: 'p-4',
					extra,
				},
			]);

			extra.color = 'blue';
			created[0].extra['color'] = 'green';

			const res = await service.read(ctx, {
				id: 'p-4',
			});

			expect(res[0].extra).to.deep.equal({
				color: 'red',
			});
		});
	});

	describe('::read', function () {
		it('should find rows by id', async function () {
			const res = await service.read(ctx, [
				{
					id: 'p-3',
				},
				{
					id: 'p-9',
				},
			]);

			expect(res).to.deep.equal([
				{
					id: 'p-3',
					title: 'three',
					views: 10,
					tags: [
						{
							name: 'blue',
						},
					],
				},
			]);
		});

		it('should return nothing for a model without rows', async function () {
			const empty = new Service(model, {
				adapter: new MemoryAdapter(),
			});

			const res = await empty.select(ctx, {});

			expect(res).to.deep.equal([]);
		});

		it('should filter, sort, and offset', async function () {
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
				offset: {
					start: '1',
					limit: 1,
				},
			});

			expect(res.map((datum) => datum.id)).to.deep.equal(['p-3']);
		});

		it('should not let a result change the stored row', async function () {
			const first = await service.read(ctx, {
				id: 'p-1',
			});

			first[0].tags[0].name = 'changed';

			const res = await service.read(ctx, {
				id: 'p-1',
			});

			expect(res[0].tags[0].name).to.equal('red');
		});

		it('should throw on actions it can not run', async function () {
			const actionable = new Service(model, {
				adapter,
				actions: {
					search: {
						type: 'string',
					},
				},
			});

			let failed = false;
			try {
				await actionable.select(ctx, {
					actions: {
						search: 'one',
					},
				});
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});
	});

	describe('::update', function () {
		it('should keep what the model does not have to itself', async function () {
			const adapter = new MemoryAdapter({
				post: [
					{
						key: 'a',
						old: 1,
					},
				],
			});
			const other = new Service(model, {
				adapter,
			});

			const res = await other.update(ctx, [
				{
					ref: {
						id: 'a',
					},
					delta: {
						views: 6,
					},
				},
			]);
			const read = await other.select(ctx, {});

			expect(res).to.deep.equal([
				{
					id: 'a',
					views: 6,
				},
			]);
			expect(read).to.deep.equal(res);
			expect(adapter.getRows('post')).to.deep.equal([
				{
					key: 'a',
					old: 1,
					info: {
						views: 6,
					},
				},
			]);
		});

		it('should only change the fields in the delta', async function () {
			const res = await service.update(ctx, [
				{
					ref: {
						id: 'p-1',
					},
					delta: {
						views: 6,
					},
				},
			]);

			expect(res).to.deep.equal([
				{
					id: 'p-1',
					title: 'one',
					views: 6,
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

			const others = await service.read(ctx, {
				id: 'p-2',
			});

			expect(others[0].views).to.equal(20);
		});

		it('should replace a list with a shorter one', async function () {
			const res = await service.update(ctx, [
				{
					ref: {
						id: 'p-1',
					},
					delta: {
						tags: [
							{
								name: 'green',
							},
						],
					},
				},
			]);

			expect(res[0].tags).to.deep.equal([
				{
					name: 'green',
				},
			]);
		});

		it('should empty a list', async function () {
			const res = await service.update(ctx, [
				{
					ref: {
						id: 'p-1',
					},
					delta: {
						tags: [],
					},
				},
			]);

			expect(res[0].tags).to.deep.equal([]);
		});

		it('should return nothing when no row matches', async function () {
			const res = await service.update(ctx, [
				{
					ref: {
						id: 'p-9',
					},
					delta: {
						views: 6,
					},
				},
			]);

			expect(res).to.deep.equal([]);
		});
	});

	describe('::delete', function () {
		it('should remove the rows and return them', async function () {
			const res = await service.delete(ctx, [
				{
					id: 'p-1',
				},
				{
					id: 'p-3',
				},
			]);

			expect(res.map((datum) => datum.id)).to.deep.equal(['p-1', 'p-3']);

			const rest = await service.select(ctx, {});

			expect(rest.map((datum) => datum.id)).to.deep.equal(['p-2']);
		});

		it('should remove nothing without ids', async function () {
			await service.delete(ctx, []);

			const res = await service.select(ctx, {});

			expect(res.length).to.equal(3);
		});
	});
});
