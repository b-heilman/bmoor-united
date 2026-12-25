import {expect} from 'chai';

import type {ContextualError} from '@bmoor/error';

import {converter} from '../converter.ts';
import {EnvironmentContext} from '../environment/context.ts';
import {hooks} from '../hooker.ts';
import type {ModelSettings} from '../model.interface.ts';
import {Model} from '../model.ts';
import {ModelContext} from '../model/context.ts';
import {selectRows} from '../query/rows.ts';
import type {RequestRead} from '../request.interface.ts';
import type {ServiceSettings} from '../service.interface.ts';
import {Service} from '../service.ts';
import {types} from '../typing.ts';
import type {ServiceContextInterface} from './context.interface.ts';
import type {ServiceSelectJoins} from './select.interface.ts';

describe('@bmoor/modeling :: joins', function () {
	let env: EnvironmentContext;
	let ctx: ServiceContextInterface;
	let reads: RequestRead[];

	function addService(
		settings: ModelSettings,
		rows: object[],
		extra: Partial<ServiceSettings> = {},
	): Service {
		const service = new Service(
			new Model(new ModelContext(hooks, converter), settings),
			Object.assign(
				{
					adapter: {
						async create() {
							return [];
						},
						async read(_, request: RequestRead) {
							reads.push(request);

							return selectRows(structuredClone(rows), request);
						},
						async update() {
							return [];
						},
					},
				},
				extra,
			),
		);

		env.addService(service);

		return service;
	}

	beforeEach(function () {
		reads = [];
		env = new EnvironmentContext(types);
		ctx = {
			hasPermission() {
				return true;
			},
			async hasClaim() {
				return true;
			},
			hasFlag() {
				return false;
			},
			getFlag() {
				return null;
			},
			getVariable() {
				return null;
			},
			getEnv() {
				return env;
			},
		};
	});

	describe('between models', function () {
		let authors: Service;
		let posts: Service;

		beforeEach(function () {
			authors = addService(
				{
					reference: 'author',
					structure: {
						id: 'id',
						name: 'name',
						posts: 'posts',
					},
					external: {
						key: 'id',
						fullName: 'name',
						'content.posts': 'posts',
					},
					info: {
						id: {
							type: 'string',
							primary: true,
						},
						name: {
							type: 'string',
						},
						posts: {
							type: 'object',
							isMany: true,
						},
					},
					relationships: [
						{
							reference: 'author-posts',
							type: 'toMany',
							mount: 'posts',
							fields: ['id'],
							other: 'post',
							otherFields: ['authorId'],
						},
					],
				},
				[
					{
						id: 'a-1',
						name: 'Ann',
					},
					{
						id: 'a-2',
						name: 'Bob',
					},
				],
			);
			posts = addService(
				{
					reference: 'post',
					structure: {
						id: 'id',
						authorId: 'authorId',
						views: 'views',
						'info.author': 'author',
						unmounted: 'unmounted',
					},
					external: {
						key: 'id',
						hits: 'views',
						writer: 'author',
					},
					info: {
						id: {
							type: 'string',
							primary: true,
						},
						authorId: {
							type: 'string',
						},
						views: {
							type: 'number',
						},
						author: {
							type: 'object',
						},
						unmounted: {
							type: 'string',
						},
					},
					relationships: [
						{
							reference: 'post-author',
							type: 'toOne',
							mount: 'author',
							fields: ['authorId'],
							other: 'author',
							otherFields: ['id'],
						},
						{
							reference: 'no-mount',
							type: 'toOne',
							fields: ['authorId'],
							other: 'author',
							otherFields: ['id'],
						},
					],
				},
				[
					{
						id: 'p-1',
						authorId: 'a-1',
						views: 5,
					},
					{
						id: 'p-2',
						authorId: 'a-1',
						views: 20,
					},
					{
						id: 'p-3',
						views: 1,
					},
					{
						id: 'p-4',
						authorId: 'gone',
						views: 1,
					},
				],
			);
		});

		it('should mount one record', async function () {
			const res = await posts.select(ctx, {
				joins: {
					'post-author': {},
				},
			});

			expect(res.map((datum) => datum.info)).to.deep.equal([
				{
					author: {
						id: 'a-1',
						name: 'Ann',
					},
				},
				{
					author: {
						id: 'a-1',
						name: 'Ann',
					},
				},
				{
					author: null,
				},
				{
					author: null,
				},
			]);
		});

		it('should mount many records with a single read', async function () {
			const res = await authors.select(ctx, {
				joins: {
					'author-posts': {},
				},
			});

			expect(res).to.deep.equal([
				{
					id: 'a-1',
					name: 'Ann',
					posts: [
						{
							id: 'p-1',
							authorId: 'a-1',
							views: 5,
						},
						{
							id: 'p-2',
							authorId: 'a-1',
							views: 20,
						},
					],
				},
				{
					id: 'a-2',
					name: 'Bob',
					posts: [],
				},
			]);
			expect(reads.length).to.equal(2);
			expect(reads[1].where).to.deep.equal({
				conditions: [
					{
						series: 'post',
						path: 'authorId',
						operator: 'in',
						value: ['a-1', 'a-2'],
					},
				],
			});
		});

		it('should not read without anything to join', async function () {
			const res = await posts.select(ctx, {
				params: {
					id: 'p-3',
				},
				joins: {
					'post-author': {},
				},
			});

			expect(res.length).to.equal(1);
			expect(reads.length).to.equal(1);
		});

		it('should filter and sort what is joined', async function () {
			const sorted = await authors.select(ctx, {
				joins: {
					'author-posts': {
						sort: [
							{
								path: 'views',
								ascending: false,
							},
						],
					},
				},
			});
			const filtered = await authors.select(ctx, {
				joins: {
					'author-posts': {
						where: {
							conditions: [
								{
									path: 'views',
									operator: 'gt',
									value: 10,
								},
							],
						},
					},
				},
			});

			const res = [sorted, filtered].map((list) =>
				(<{id: string}[]>list[0].posts).map(({id}) => id),
			);

			expect(res).to.deep.equal([['p-2', 'p-1'], ['p-2']]);
		});

		it('should join what is joined', async function () {
			const res = await posts.select(ctx, {
				params: {
					id: 'p-1',
				},
				joins: {
					'post-author': {
						joins: {
							'author-posts': {},
						},
					},
				},
			});

			expect(res).to.deep.equal([
				{
					id: 'p-1',
					authorId: 'a-1',
					views: 5,
					info: {
						author: {
							id: 'a-1',
							name: 'Ann',
							posts: [
								{
									id: 'p-1',
									authorId: 'a-1',
									views: 5,
								},
								{
									id: 'p-2',
									authorId: 'a-1',
									views: 20,
								},
							],
						},
					},
				},
			]);
		});

		it('should only mount what the other controller allows', async function () {
			posts.settings.controller = {
				async canRead(_, datums) {
					return datums.filter((datum) => datum.id !== 'p-1');
				},
				async canCreate(_, datums) {
					return datums;
				},
				async canUpdate(_, content) {
					return content;
				},
				async canDelete(_, datums) {
					return datums;
				},
			};

			const res = await authors.select(ctx, {
				params: {
					id: 'a-1',
				},
				joins: {
					'author-posts': {},
				},
			});

			expect(res[0].posts).to.deep.equal([
				{
					id: 'p-2',
					authorId: 'a-1',
					views: 20,
				},
			]);
		});

		it('should run the hooks of the other service', async function () {
			posts.hooks.onDeflate = (_, datum) => {
				if (datum.authorId) {
					datum.authorId = 'stored-' + datum.authorId;
				}
			};

			await authors.select(ctx, {
				joins: {
					'author-posts': {},
				},
			});

			const res = reads[1].where.conditions[0]['value'];

			expect(res).to.deep.equal(['stored-a-1', 'stored-a-2']);
		});

		it('should use external paths for an external select', async function () {
			const res = await authors.externalSelect(ctx, {
				params: {
					key: 'a-1',
				},
				joins: {
					'author-posts': {
						where: {
							conditions: [
								{
									path: 'hits',
									operator: 'gt',
									value: 10,
								},
							],
						},
						joins: {
							'post-author': {},
						},
					},
				},
			});

			// post's authorId isn't external, but it still joins on it
			expect(res).to.deep.equal([
				{
					key: 'a-1',
					fullName: 'Ann',
					content: {
						posts: [
							{
								key: 'p-2',
								hits: 20,
								writer: {
									key: 'a-1',
									fullName: 'Ann',
									content: {},
								},
							},
						],
					},
				},
			]);
		});

		it('should throw on what it can not join', async function () {
			const res = [];

			async function run(joins: ServiceSelectJoins) {
				try {
					await posts.select(ctx, {
						joins,
					});
				} catch (ex) {
					res.push((<ContextualError>ex).contexts[0].code);
				}
			}

			await run({
				unknown: {},
			});
			await run({
				'no-mount': {},
			});

			env.services = {};
			await run({
				'post-author': {},
			});

			expect(res).to.deep.equal([
				'BM_MODELING_JOIN_RELATIONSHIP',
				'BM_MODELING_JOIN_MOUNT',
				'BM_MODELING_JOIN_SERVICE',
			]);
		});
	});

	describe('lists', function () {
		let orders: Service;

		beforeEach(function () {
			addService(
				{
					reference: 'product',
					structure: {
						shop: 'shop',
						sku: 'sku',
						name: 'name',
					},
					info: {
						shop: {
							type: 'string',
							primary: true,
						},
						sku: {
							type: 'number',
							primary: true,
						},
						name: {
							type: 'string',
						},
					},
				},
				[
					{
						shop: 'x',
						sku: 1,
						name: 'x one',
					},
					{
						shop: 'y',
						sku: 1,
						name: 'y one',
					},
					{
						shop: 'x',
						sku: 2,
						name: 'x two',
					},
				],
			);
			addService(
				{
					reference: 'tag',
					structure: {
						id: 'id',
					},
					info: {
						id: {
							type: 'string',
							primary: true,
						},
					},
				},
				[
					{
						id: 't-1',
					},
					{
						id: 't-2',
					},
					{
						id: 't-3',
					},
				],
			);
			orders = addService(
				{
					reference: 'order',
					structure: [
						{
							path: 'id',
							ref: 'id',
						},
						{
							path: 'shop',
							ref: 'shop',
						},
						{
							path: 'items[].sku',
							ref: 'sku',
						},
						{
							path: 'items[].product',
							ref: 'product',
						},
						{
							path: 'tagIds',
							ref: 'tagIds',
						},
						{
							path: 'tags',
							ref: 'tags',
						},
					],
					external: [
						{
							path: 'id',
							ref: 'id',
						},
						{
							path: 'cart.lines[].code',
							ref: 'sku',
						},
						{
							path: 'cart.lines[].item',
							ref: 'product',
						},
					],
					info: {
						id: {
							type: 'string',
							primary: true,
						},
						shop: {
							type: 'string',
						},
						sku: {
							type: 'number',
						},
						product: {
							type: 'object',
						},
						tagIds: {
							type: 'string',
							isMany: true,
						},
						tags: {
							type: 'object',
							isMany: true,
						},
					},
					relationships: [
						{
							reference: 'item-product',
							type: 'toOne',
							mount: 'product',
							fields: ['shop', 'sku'],
							other: 'product',
							otherFields: ['shop', 'sku'],
						},
						{
							reference: 'order-tags',
							type: 'toMany',
							mount: 'tags',
							fields: ['tagIds'],
							other: 'tag',
							otherFields: ['id'],
						},
					],
				},
				[
					{
						id: 'o-1',
						shop: 'x',
						items: [
							{
								sku: 2,
							},
							{},
							{
								sku: 1,
							},
						],
						tagIds: ['t-3', 't-1'],
					},
					{
						id: 'o-2',
						shop: 'y',
						items: [],
					},
					{
						id: 'o-3',
						shop: 'y',
					},
				],
			);
		});

		it('should join each item on its own values', async function () {
			const res = await orders.select(ctx, {
				joins: {
					'item-product': {},
				},
			});

			expect(res).to.deep.equal([
				{
					id: 'o-1',
					shop: 'x',
					items: [
						{
							sku: 2,
							product: {
								shop: 'x',
								sku: 2,
								name: 'x two',
							},
						},
						{
							product: null,
						},
						{
							sku: 1,
							product: {
								shop: 'x',
								sku: 1,
								name: 'x one',
							},
						},
					],
					tagIds: ['t-3', 't-1'],
				},
				{
					id: 'o-2',
					shop: 'y',
					items: [],
				},
				{
					id: 'o-3',
					shop: 'y',
				},
			]);
		});

		it('should mount on the external version of a list', async function () {
			const res = await orders.externalSelect(ctx, {
				params: {
					id: 'o-1',
				},
				joins: {
					'item-product': {
						where: {
							conditions: [
								{
									path: 'sku',
									operator: 'eq',
									value: 1,
								},
							],
						},
					},
				},
			});

			expect(res).to.deep.equal([
				{
					id: 'o-1',
					cart: {
						lines: [
							{
								code: 2,
								item: null,
							},
							{
								item: null,
							},
							{
								code: 1,
								item: {
									shop: 'x',
									sku: 1,
									name: 'x one',
								},
							},
						],
					},
				},
			]);
		});

		it('should join on any value of a list', async function () {
			const res = await orders.select(ctx, {
				joins: {
					'order-tags': {},
				},
			});

			expect(res.map((datum) => datum.tags)).to.deep.equal([
				[
					{
						id: 't-1',
					},
					{
						id: 't-3',
					},
				],
				[],
				[],
			]);
		});
	});
});
