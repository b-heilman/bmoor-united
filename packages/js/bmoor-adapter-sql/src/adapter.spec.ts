import {PGlite} from '@electric-sql/pglite';
import {expect} from 'chai';
import {DatabaseSync} from 'node:sqlite';

import {MemoryAdapter} from '@bmoor/adapter-memory';
import {Context} from '@bmoor/context';
import {
	Model,
	ModelContext,
	QueryStatement,
	Service,
	converter,
	hooks,
} from '@bmoor/modeling';
import type {
	ServiceSelectCondition,
	ServiceSelectExpression,
} from '@bmoor/modeling';

import type {SqlQueryFn} from './adapter.interface.ts';
import {SqlAdapter} from './adapter.ts';
import {postgres} from './dialect/postgres.ts';
import {sqlite} from './dialect/sqlite.ts';

const databases = [
	{
		name: 'sqlite',
		dialect: sqlite,
		types: {
			int: 'INTEGER',
			number: 'REAL',
			boolean: 'INTEGER',
			json: 'TEXT',
		},
		async open(): Promise<SqlQueryFn> {
			const db = new DatabaseSync(':memory:');

			return async function (sql, params) {
				return db.prepare(sql).all(...(<string[]>params));
			};
		},
	},
	{
		name: 'postgres',
		dialect: postgres,
		types: {
			int: 'BIGINT',
			number: 'DOUBLE PRECISION',
			boolean: 'BOOLEAN',
			json: 'JSONB',
		},
		async open(): Promise<SqlQueryFn> {
			const db = await PGlite.create();

			return async function (sql, params) {
				return (await db.query<object>(sql, params)).rows;
			};
		},
	},
];

for (const database of databases) {
	describe('@bmoor/adapter-sql :: ' + database.name, function () {
		// starting a postgres takes a moment
		this.timeout(30000);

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
				createdAt: {
					type: 'int',
				},
				isLive: {
					type: 'boolean',
				},
				scores: {
					type: 'number',
					isMany: true,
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
					path: 'info.title',
					ref: 'title',
				},
				{
					path: 'info.views',
					ref: 'views',
				},
				{
					path: 'createdAt',
					ref: 'createdAt',
				},
				{
					path: 'isLive',
					ref: 'isLive',
				},
				{
					path: 'scores',
					ref: 'scores',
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
		});
		const rows = [
			{
				id: 'a',
				info: {
					title: 'it\'s "one"',
					views: 1.5,
				},
				createdAt: 1797650677342,
				isLive: true,
				scores: [1, 20],
				tags: [
					{
						name: 'red',
					},
					{
						name: 'blue',
					},
				],
				extra: {
					color: 'red',
				},
			},
			{
				id: 'b',
				info: {
					title: 'two',
					views: 10,
				},
				isLive: false,
				scores: [],
				tags: [
					{
						name: 'blue',
					},
				],
				extra: 'text',
			},
			{
				id: 'c',
				info: {
					title: 'three',
				},
			},
		];

		let query: SqlQueryFn;
		let service: Service;
		let memory: Service;

		before(async function () {
			query = await database.open();
		});

		beforeEach(async function () {
			const types = database.types;

			await query('DROP TABLE IF EXISTS "posts"', []);
			await query(
				`CREATE TABLE "posts" (
					"id" TEXT PRIMARY KEY,
					"info.title" TEXT,
					"info.views" ${types.number},
					"createdAt" ${types.int},
					"isLive" ${types.boolean},
					"scores" ${types.json},
					"tags[].name" ${types.json},
					"extra" ${types.json}
				)`,
				[],
			);

			service = new Service(model, {
				adapter: new SqlAdapter({
					dialect: database.dialect,
					query,
					tables: {
						post: 'posts',
					},
				}),
			});
			memory = new Service(model, {
				adapter: new MemoryAdapter(),
			});

			await service.create(ctx, structuredClone(rows));
			await memory.create(ctx, structuredClone(rows));
		});

		describe('::create', function () {
			it('should return and store every type', async function () {
				const added = Object.assign({}, rows[0], {
					id: 'd',
				});

				const res = await service.create(ctx, [added]);

				expect(res).to.deep.equal([added]);

				const stored = await service.read(ctx, {
					id: 'd',
				});

				expect(stored).to.deep.equal([added]);
			});

			it('should fail on a duplicate id', async function () {
				let failed = false;
				try {
					await service.create(ctx, [
						{
							id: 'a',
						},
					]);
					// eslint-disable-next-line
				} catch (ex) {
					failed = true;
				}

				expect(failed).to.equal(true);
			});

			it('should do nothing without content', async function () {
				const res = await service.create(ctx, []);

				expect(res).to.deep.equal([]);
			});
		});

		describe('::read', function () {
			async function compare(where: ServiceSelectExpression) {
				const query = {
					where,
					sort: [
						{
							path: 'id',
							ascending: true,
						},
					],
				};

				expect(await service.select(ctx, query)).to.deep.equal(
					await memory.select(ctx, query),
				);
			}

			it('should match the same rows as the memory adapter', async function () {
				const conditions: [string, string, unknown][] = [
					['info.title', 'eq', 'it\'s "one"'],
					['info.title', 'eq', null],
					['info.title', 'eq', undefined],
					['info.views', 'eq', 10],
					['info.views', 'eq', null],
					['info.views', 'gt', 1.5],
					['info.views', 'gte', 1.5],
					['info.views', 'lt', 10],
					['info.views', 'lte', 10],
					['info.views', 'lt', null],
					['info.views', 'in', [10, null]],
					['createdAt', 'eq', 1797650677342],
					['isLive', 'eq', true],
					['isLive', 'eq', false],
					['id', 'in', ['a', 'c', 'z']],
					['id', 'in', []],
					['tags[].name', 'eq', 'blue'],
					['tags[].name', 'eq', 'red'],
					['tags[].name', 'in', ['red', 'green']],
					['scores', 'eq', 20],
					['scores', 'gt', 5],
					['scores', 'lt', 1],
					['tags[].name', 'eq', null],
					['tags[].name', 'in', ['red', null]],
					['scores', 'eq', null],
					['scores', 'eq', [1, 20]],
					['scores', 'in', [[1, 20], 1]],
				];

				for (const [path, operator, value] of conditions) {
					await compare({
						conditions: [
							<ServiceSelectCondition>{
								path,
								operator,
								value,
							},
						],
					});
				}
			});

			it('should nest and / or like the memory adapter', async function () {
				await compare({
					join: 'or',
					conditions: [
						{
							path: 'id',
							operator: 'eq',
							value: 'c',
						},
						{
							conditions: [
								{
									path: 'isLive',
									operator: 'eq',
									value: true,
								},
								{
									path: 'info.views',
									operator: 'lt',
									value: 5,
								},
							],
						},
					],
				});
				await compare({
					join: 'or',
					conditions: [],
				});
				await compare({
					conditions: [],
				});
			});

			it('should sort and offset like the memory adapter', async function () {
				for (const ascending of [true, false]) {
					const query = {
						sort: [
							{
								path: 'info.views',
								ascending,
							},
						],
						offset: {
							start: '1',
							limit: 2,
						},
					};

					const res = await service.select(ctx, query);

					expect(res).to.deep.equal(await memory.select(ctx, query));
				}
			});

			it('should compare structured values', async function () {
				const res = await service.select(ctx, {
					params: {
						extra: {
							color: 'red',
						},
					},
				});

				expect(res.map((datum) => datum.id)).to.deep.equal(['a']);
			});

			it('should treat values as values', async function () {
				const res = await service.read(ctx, {
					id: "a' OR 1 = 1 --",
				});

				expect(res).to.deep.equal([]);
			});

			it('should join models', async function () {
				await query('DROP TABLE IF EXISTS "comment"', []);
				await query(
					'CREATE TABLE "comment" ("id" TEXT, "postId" TEXT)',
					[],
				);
				await query(
					`INSERT INTO "comment" VALUES ('c-1', 'a'), ('c-2', 'a')`,
					[],
				);

				const statement = new QueryStatement('post', {
					fields: [
						{
							path: 'id',
							type: 'string',
						},
					],
				});
				statement.addModel('comment', {
					fields: [
						{
							path: 'id',
							as: 'commentId',
							type: 'string',
						},
					],
				});
				statement.addModelJoin(
					'comment',
					'post',
					[
						{
							from: 'postId',
							to: 'id',
						},
					],
					true,
				);

				const res = await service.settings.adapter.read(ctx, {
					select: Object.assign(statement.getSelect(), {
						sorts: [
							{
								series: 'post',
								path: 'id',
								ascending: true,
							},
							{
								series: 'comment',
								path: 'id',
								ascending: true,
							},
						],
					}),
					where: statement.getWhere(),
				});

				expect(res).to.deep.equal([
					{
						id: 'a',
						commentId: 'c-1',
					},
					{
						id: 'a',
						commentId: 'c-2',
					},
					{
						id: 'b',
					},
					{
						id: 'c',
					},
				]);
			});
		});

		describe('::update', function () {
			it('should only change the fields in the delta', async function () {
				const sorted = {
					sort: [
						{
							path: 'id',
							ascending: true,
						},
					],
				};
				const changes = [
					{
						ref: {
							id: 'a',
						},
						delta: {
							info: {
								views: 7,
							},
							isLive: false,
							tags: [
								{
									name: 'green',
								},
							],
						},
					},
				];

				const res = await service.update(ctx, structuredClone(changes));

				expect(res).to.deep.equal(await memory.update(ctx, changes));
				expect(await service.select(ctx, sorted)).to.deep.equal(
					await memory.select(ctx, sorted),
				);
			});

			it('should clear a value with null', async function () {
				const res = await service.update(ctx, [
					{
						ref: {
							id: 'b',
						},
						delta: {
							extra: null,
							isLive: null,
						},
					},
				]);

				expect('extra' in res[0]).to.equal(false);
				expect('isLive' in res[0]).to.equal(false);
			});

			it('should return the row without anything to change', async function () {
				const res = await service.update(ctx, [
					{
						ref: {
							id: 'c',
						},
						delta: {},
					},
				]);

				expect(res).to.deep.equal([rows[2]]);
			});
		});

		describe('::delete', function () {
			it('should remove the rows and return them', async function () {
				const res = await service.delete(ctx, [
					{
						id: 'a',
					},
				]);

				expect(res).to.deep.equal([rows[0]]);

				const rest = await service.select(ctx, {});

				expect(rest.length).to.equal(2);
			});

			it('should remove nothing without ids', async function () {
				await service.delete(ctx, []);

				const res = await service.select(ctx, {});

				expect(res.length).to.equal(3);
			});
		});
	});
}
