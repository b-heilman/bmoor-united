import {PGlite} from '@electric-sql/pglite';
import {expect} from 'chai';
import {DatabaseSync} from 'node:sqlite';

import {MemoryAdapter} from '@bmoor/adapter-memory';
import {Context} from '@bmoor/context';
import type {ContextualError} from '@bmoor/error';
import {
	Model,
	ModelContext,
	QueryStatement,
	Service,
	converter,
	hooks,
} from '@bmoor/modeling';
import type {
	ModelSettings,
	ServiceSelectCondition,
	ServiceSelectExpression,
} from '@bmoor/modeling';

import type {SqlQueryFn} from './adapter.interface.ts';
import {SqlAdapter} from './adapter.ts';
import type {SqlColumn} from './dialect.interface.ts';
import {postgres} from './dialect/postgres.ts';
import {sqlite} from './dialect/sqlite.ts';
import {prepareColumns, prepareTable} from './sql.ts';

const databases = [
	{
		name: 'sqlite',
		schema: 'main',
		dialect: sqlite,
		async open(): Promise<SqlQueryFn> {
			const db = new DatabaseSync(':memory:');

			return async function (sql, params) {
				return db.prepare(sql).all(...(<string[]>params));
			};
		},
	},
	{
		name: 'postgres',
		schema: 'public',
		dialect: postgres,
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
					type: 'timestamp_ms',
				},
				seenAt: {
					type: 'timestamp_s',
				},
				madeAt: {
					type: 'datetime',
				},
				dates: {
					type: 'datetime',
					isMany: true,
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
					path: 'seenAt',
					ref: 'seenAt',
				},
				{
					path: 'madeAt',
					ref: 'madeAt',
				},
				{
					path: 'dates',
					ref: 'dates',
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
				seenAt: 1797650677,
				madeAt: new Date(1797650677342),
				dates: [new Date(0), new Date(1797650677342)],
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
				madeAt: new Date(0),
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
			await query('DROP TABLE IF EXISTS "posts"', []);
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

			await service.settings.adapter.install(model);
			await service.create(ctx, structuredClone(rows));
			await memory.create(ctx, structuredClone(rows));
		});

		describe('::install', function () {
			it('should keep the rows of an existing table', async function () {
				await service.settings.adapter.install(model);

				const res = await service.select(ctx, {});

				expect(res.length).to.equal(3);
			});

			it('should only require the primary fields', async function () {
				const strict = new Model(new ModelContext(hooks, converter), {
					reference: 'strict "one"',
					info: {
						left: {
							type: 'string',
							primary: true,
						},
						right: {
							type: 'int',
							primary: true,
						},
						name: {
							type: 'string',
						},
						label: {
							type: 'string',
						},
					},
					structure: [
						{
							path: 'left',
							ref: 'left',
						},
						{
							path: 'right',
							ref: 'right',
						},
						{
							path: 'info.name',
							ref: 'name',
						},
						{
							path: 'items[].label',
							ref: 'label',
						},
					],
				});
				const adapter = new SqlAdapter({
					dialect: database.dialect,
					query,
				});
				const strictService = new Service(strict, {
					adapter,
				});

				await query('DROP TABLE IF EXISTS "strict ""one"""', []);
				await adapter.install(strict);

				const res = [];
				for (const datum of [
					{
						left: 'a',
						right: 1,
						info: {
							name: 'x',
						},
					},
					{
						left: 'a',
						right: 2,
						info: {
							name: 'x',
						},
					},
					// the same key again
					{
						left: 'a',
						right: 1,
						info: {
							name: 'x',
						},
					},
					// half of a key
					{
						right: 3,
						info: {
							name: 'x',
						},
					},
					// just the key
					{
						left: 'b',
						right: 1,
					},
				]) {
					try {
						await strictService.create(ctx, [datum]);
						res.push(true);
						// eslint-disable-next-line
					} catch (ex) {
						res.push(false);
					}
				}

				expect(res).to.deep.equal([true, true, false, false, true]);
			});

			describe('with a changed model', function () {
				function makeModel(info: object) {
					const structure = {};

					for (const ref of Object.keys(info)) {
						structure[ref] = ref;
					}

					return new Model(new ModelContext(hooks, converter), {
						reference: 'changing',
						info: <ModelSettings['info']>info,
						structure,
					});
				}

				async function getColumns(): Promise<string[]> {
					const {sql, params} = prepareColumns(
						adapter.settings,
						makeModel(before),
					);

					return (<SqlColumn[]>await query(sql, params)).map(
						(column) => column.name,
					);
				}

				const before = {
					id: {
						type: 'string',
						primary: true,
					},
					views: {
						type: 'int',
					},
				};

				let adapter: SqlAdapter;

				beforeEach(async function () {
					adapter = new SqlAdapter({
						dialect: database.dialect,
						query,
						tables: {
							changing: database.schema + '.changing',
						},
					});

					await query('DROP TABLE IF EXISTS "changing"', []);
					await adapter.install(makeModel(before));
					await new Service(makeModel(before), {
						adapter,
					}).create(ctx, [
						{
							id: 'a',
							views: 5,
						},
					]);
				});

				it('should add new fields and keep removed ones', async function () {
					const after = makeModel({
						id: {
							type: 'string',
							primary: true,
						},
						title: {
							type: 'string',
						},
						extra: {
							type: 'json',
						},
					});
					const changed = new Service(after, {
						adapter,
					});

					await adapter.install(after);
					await adapter.install(after);
					await changed.create(ctx, [
						{
							id: 'b',
							title: 'two',
							extra: [1],
						},
					]);

					const res = await changed.select(ctx, {});

					expect(res).to.deep.equal([
						{
							id: 'a',
						},
						{
							id: 'b',
							title: 'two',
							extra: [1],
						},
					]);
					expect(await getColumns()).to.deep.equal([
						'id',
						'views',
						'title',
						'extra',
					]);
				});

				it('should throw before it changes anything', async function () {
					const res = [];

					for (const info of [
						{
							id: before.id,
							title: {
								type: 'string',
							},
							views: {
								type: 'string',
							},
						},
						{
							id: before.id,
							title: {
								type: 'string',
							},
							views: {
								type: 'int',
								primary: true,
							},
						},
						{
							key: before.id,
							views: before.views,
						},
					]) {
						try {
							await adapter.install(makeModel(info));
							res.push(null);
						} catch (ex) {
							res.push((<ContextualError>ex).contexts[0].code);
						}
					}

					expect(res).to.deep.equal([
						'BM_ADAPTER_SQL_TYPE_CHANGED',
						'BM_ADAPTER_SQL_PRIMARY_CHANGED',
						'BM_ADAPTER_SQL_PRIMARY_CHANGED',
					]);
					expect(await getColumns()).to.deep.equal(['id', 'views']);
				});

				it('should accept a table made by hand', async function () {
					await query('DROP TABLE "changing"', []);
					await query(
						'CREATE TABLE "changing" ("id" VARCHAR(20), "views" SMALLINT)',
						[],
					);

					await adapter.install(
						makeModel(
							Object.assign(
								{
									title: {
										type: 'string',
									},
								},
								before,
							),
						),
					);

					const res = await getColumns();

					expect(res).to.deep.equal(['id', 'views', 'title']);
				});
			});

			it('should need a column type for other types', async function () {
				const other = new Model(new ModelContext(hooks, converter), {
					reference: 'other',
					info: {
						id: {
							type: 'uuid',
							primary: true,
						},
					},
					structure: {
						id: 'id',
					},
				});

				let failed = false;
				try {
					prepareTable(
						{
							dialect: database.dialect,
						},
						other,
					);
					// eslint-disable-next-line
				} catch (ex) {
					failed = true;
				}

				const res = prepareTable(
					{
						dialect: database.dialect,
						tables: {
							other: 'app.others',
						},
						types: {
							uuid: 'UUID',
						},
					},
					other,
				).sql;

				expect(failed).to.equal(true);
				expect(res).to.equal(
					'CREATE TABLE IF NOT EXISTS "app"."others" ' +
						'("id" UUID NOT NULL, PRIMARY KEY ("id"))',
				);
			});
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
					['madeAt', 'eq', new Date(1797650677342)],
					['madeAt', 'lt', new Date(1000)],
					['madeAt', 'in', [new Date(0), null]],
					['dates', 'eq', new Date(0)],
					['dates', 'gt', new Date(1000)],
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
