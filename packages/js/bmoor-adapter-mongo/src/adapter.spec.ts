import {expect} from 'chai';
import {find} from 'mingo';
import {updateMany} from 'mingo/updater';
import {BSON, MongoClient, ObjectId} from 'mongodb';

import {MemoryAdapter} from '@bmoor/adapter-memory';
import {Context} from '@bmoor/context';
import {
	Converter,
	Model,
	ModelContext,
	Service,
	converter,
	hooks,
} from '@bmoor/modeling';
import type {
	ServiceSelectCondition,
	ServiceSelectExpression,
} from '@bmoor/modeling';

import type {
	MongoCollectionInterface,
	MongoDbInterface,
	MongoDocument,
} from './adapter.interface.ts';
import {MongoAdapter} from './adapter.ts';

function copy(docs: MongoDocument[]): MongoDocument[] {
	return docs.map((doc) => BSON.deserialize(BSON.serialize(doc)));
}

// mingo runs mongo's query language on a list, bson makes it as strict as the real thing
class FakeCollection implements MongoCollectionInterface {
	docs: MongoDocument[] = [];
	unique: string[] = null;

	find(filter, options: Parameters<MongoCollectionInterface['find']>[1]) {
		const cursor = find(this.docs, filter, options.projection);

		if (options.sort) {
			cursor.sort(Object.fromEntries(options.sort));
		}

		if (options.skip) {
			cursor.skip(options.skip);
		}

		if (options.limit) {
			cursor.limit(options.limit);
		}

		return {
			async toArray() {
				return copy(<MongoDocument[]>cursor.all());
			},
		};
	}

	async createIndex(keys: Record<string, 1>) {
		this.unique = Object.keys(keys);
	}

	async insertMany(docs) {
		// good enough for one insert at a time, and keys that aren't nested
		if (this.unique) {
			const toKey = (doc) =>
				JSON.stringify(this.unique.map((path) => doc[path]));
			const taken = this.docs.map(toKey);

			if (docs.some((doc) => taken.includes(toKey(doc)))) {
				throw new Error('duplicate key');
			}
		}

		for (const doc of docs) {
			if (!('_id' in doc)) {
				doc._id = new ObjectId();
			}
		}

		this.docs.push(...copy(docs));
	}

	async updateMany(filter, update) {
		updateMany(this.docs, filter, update);
	}

	async deleteMany(filter) {
		const removed = find(this.docs, filter).all();

		this.docs = this.docs.filter((doc) => !removed.includes(doc));

		return {
			deletedCount: removed.length,
		};
	}
}

class FakeDb {
	collections: Record<string, FakeCollection> = {};

	collection(name: string): FakeCollection {
		if (!this.collections[name]) {
			this.collections[name] = new FakeCollection();
		}

		return this.collections[name];
	}
}

interface Database {
	name: string;
	open(): Promise<{
		db: MongoDbInterface;
		clear(): Promise<void>;
		close(): Promise<void>;
	}>;
}

const databases: Database[] = [
	{
		name: 'mingo',
		async open() {
			const db = new FakeDb();

			return {
				db,
				async clear() {
					db.collections = {};
				},
				async close() {
					db.collections = {};
				},
			};
		},
	},
];

// mingo isn't quite mongo, so point this at a server when you change the queries
if (process.env.MONGO_URL) {
	databases.push({
		name: 'server',
		async open() {
			const client = await MongoClient.connect(process.env.MONGO_URL);
			// a name of its own, since it gets dropped
			const db = client.db('bmoor_spec_' + new ObjectId().toString());

			return {
				db,
				async clear() {
					await db.dropDatabase();
				},
				async close() {
					await db.dropDatabase();
					await client.close();
				},
			};
		},
	});
}

for (const database of databases) {
	describe('@bmoor/adapter-mongo :: ' + database.name, function () {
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

		let connection: Awaited<ReturnType<Database['open']>>;
		let db: MongoDbInterface;
		let service: Service;
		let memory: Service;

		before(async function () {
			connection = await database.open();
			db = connection.db;
		});

		after(async function () {
			await connection.close();
		});

		beforeEach(async function () {
			await connection.clear();

			service = new Service(model, {
				adapter: new MongoAdapter({
					db,
					collections: {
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

		describe('::constructor', function () {
			it('should take a db from the mongodb driver', function () {
				const adapter = new MongoAdapter({
					db: new MongoClient('mongodb://localhost').db('test'),
				});

				const res = 'find' in adapter.getCollection('post');

				expect(res).to.equal(true);
			});
		});

		describe('::install', function () {
			it('should stop duplicate ids', async function () {
				await service.settings.adapter.install(model);
				// the second time shouldn't matter
				await service.settings.adapter.install(model);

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

				const res = await service.select(ctx, {});

				expect(failed).to.equal(true);
				expect(res.length).to.equal(3);
			});

			it('should not index _id again', async function () {
				const adapter = new MongoAdapter({
					db: {
						collection() {
							throw new Error('nothing to do here');
						},
					},
				});

				const res = await adapter.install(
					new Model(new ModelContext(hooks, converter), {
						reference: 'author',
						info: {
							id: {
								type: 'string',
								primary: true,
							},
						},
						structure: {
							id: 'id',
						},
						storage: {
							_id: 'id',
						},
					}),
				);

				expect(res).to.equal(undefined);
			});
		});

		describe('::create', function () {
			it('should store nested documents', async function () {
				const res = await service.create(ctx, [
					Object.assign({}, rows[0], {
						id: 'd',
					}),
				]);

				expect(res).to.deep.equal([
					Object.assign({}, rows[0], {
						id: 'd',
					}),
				]);

				const docs = await db
					.collection('posts')
					.find(
						{
							id: 'd',
						},
						{
							projection: {
								_id: 0,
							},
						},
					)
					.toArray();

				expect(docs).to.deep.equal(res);
			});

			it('should do nothing without content', async function () {
				const res = await service.create(ctx, []);

				expect(res).to.deep.equal([]);
			});

			it('should return the ids mongo makes', async function () {
				const ids = new Converter({
					string: {
						objectId: (v: string) => new ObjectId(v),
					},
					objectId: {
						string: (v: ObjectId) => v.toString(),
					},
				});
				const authors = new Service(
					new Model(new ModelContext(hooks, ids), {
						reference: 'author',
						info: {
							id: {
								type: 'string',
								storage: 'objectId',
								primary: true,
							},
							name: {
								type: 'string',
							},
						},
						structure: {
							id: 'id',
							name: 'name',
						},
						storage: {
							_id: 'id',
							name: 'name',
						},
					}),
					{
						adapter: new MongoAdapter({
							db,
						}),
					},
				);

				const res = await authors.create(ctx, [
					{
						name: 'Bob',
					},
				]);

				expect(ObjectId.isValid(<string>res[0].id)).to.equal(true);
				expect(
					await authors.read(ctx, {
						id: res[0].id,
					}),
				).to.deep.equal(res);
				expect(
					await authors.delete(ctx, [
						{
							id: res[0].id,
						},
					]),
				).to.deep.equal(res);
				expect(await authors.select(ctx, {})).to.deep.equal([]);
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

			it('should not find a null in an empty list', async function () {
				const added = {
					id: 'e',
					scores: [],
					tags: [],
				};

				await service.create(ctx, [structuredClone(added)]);
				await memory.create(ctx, [structuredClone(added)]);

				for (const path of ['scores', 'tags[].name']) {
					await compare({
						conditions: [
							{
								path,
								operator: 'eq',
								value: null,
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

			it('should return nothing for a limit of 0', async function () {
				const res = await service.select(ctx, {
					offset: {
						start: '0',
						limit: 0,
					},
				});

				expect(res).to.deep.equal([]);
			});

			it('should treat values as values', async function () {
				const res = await service.select(ctx, {
					where: {
						conditions: [
							{
								path: 'extra',
								operator: 'eq',
								value: {
									$ne: null,
								},
							},
						],
					},
				});

				expect(res).to.deep.equal([]);
			});
		});

		describe('::update', function () {
			it('should only change the fields in the delta', async function () {
				const query = {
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
							isLive: null,
							scores: [3],
							tags: [
								{
									name: 'green',
								},
							],
						},
					},
					{
						ref: {
							id: 'b',
						},
						delta: {
							tags: [],
						},
					},
				];

				const res = await service.update(ctx, structuredClone(changes));

				expect(res).to.deep.equal(await memory.update(ctx, changes));
				expect(await service.select(ctx, query)).to.deep.equal(
					await memory.select(ctx, query),
				);
			});

			it('should return a row whose id changed', async function () {
				const res = await service.update(ctx, [
					{
						ref: {
							id: 'c',
						},
						delta: {
							id: 'z',
						},
					},
				]);

				expect(res).to.deep.equal([
					Object.assign({}, rows[2], {
						id: 'z',
					}),
				]);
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
