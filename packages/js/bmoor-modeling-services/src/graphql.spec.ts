import {ApolloServer} from '@apollo/server';
import {strict as assert} from 'assert';
import {expect} from 'chai';
import {stub} from 'sinon';

import type {ContextualError} from '@bmoor/error';
import type {
	ServiceAdapterInterface,
	ServiceContextInterface,
} from '@bmoor/modeling';
import {
	Converter,
	EnvironmentContext,
	Model,
	ModelContext,
	Service,
	converter,
	hooks,
	selectRows,
	types,
} from '@bmoor/modeling';
import {FieldNeed} from '@bmoor/schema';

import {Graphql} from './graphql.ts';

describe('@bmoor/modeling-services : graphql', function () {
	const modelCtx = new ModelContext(hooks, converter);
	let env: EnvironmentContext;
	let adapter1: ServiceAdapterInterface;
	let adapter2: ServiceAdapterInterface;
	let adapter3: ServiceAdapterInterface;
	let callCtx: ServiceContextInterface;

	beforeEach(function () {
		env = new EnvironmentContext(types);

		callCtx = {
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
				return null;
			},
		};

		adapter1 = {
			async create() {
				return [{junk: 'create - 1'}];
			},
			async read() {
				return [{junk: 'read - 1'}];
			},
			async update() {
				return [{junk: 'update - 1'}];
			},
			async delete() {
				return 0;
			},
		};

		adapter2 = {
			async create() {
				return [{junk: 'create - 2'}];
			},
			async read() {
				return [{junk: 'read - 2'}];
			},
			async update() {
				return [{junk: 'update - 2'}];
			},
			async delete() {
				return 0;
			},
		};

		adapter3 = {
			async create() {
				return [{junk: 'create - 3'}];
			},
			async read() {
				return [{junk: 'read - 3'}];
			},
			async update() {
				return [{junk: 'update - 3'}];
			},
			async delete() {
				return 0;
			},
		};

		env.addService(
			new Service(
				new Model(modelCtx, {
					reference: 's-1',
					info: {
						foo: {
							primary: true,
							type: 'string',
						},
						bar: {
							type: 'number',
						},
					},
					structure: [
						{
							path: 'foo',
							ref: 'foo',
						},
						{
							path: 'bar',
							ref: 'bar',
						},
					],
				}),
				{
					adapter: adapter1,
				},
			),
		);

		env.addService(
			new Service(
				new Model(modelCtx, {
					reference: 's-2',
					info: {
						hello: {
							primary: true,
							type: 'string',
						},
						world: {
							type: 'number',
						},
					},
					structure: [
						{
							path: 'hello',
							ref: 'hello',
						},
						{
							path: 'world',
							ref: 'world',
						},
					],
				}),
				{
					adapter: adapter2,
					actions: {
						eins: {
							type: 'string',
						},
						zwei: {
							type: 'float',
						},
					},
				},
			),
		);

		env.addService(
			new Service(
				new Model(modelCtx, {
					reference: 's-3',
					info: {
						id: {
							primary: true,
							type: 'string',
						},
						otherId: {
							need: FieldNeed.required,
							type: 'string',
						},
						mount: {
							type: 'object',
							isMany: true,
						},
						parent: {
							type: 'object',
						},
					},
					structure: [
						{
							path: 'id',
							ref: 'id',
						},
						{
							path: 'otherId',
							ref: 'otherId',
						},
						{
							path: 'mount',
							ref: 'mount',
						},
						{
							path: 'parent',
							ref: 'parent',
						},
					],
					relationships: [
						{
							reference: 'parent',
							type: 'toOne',
							mount: 'parent',
							fields: ['otherId'],
							other: 's-2',
							otherFields: ['hello'],
						},
						{
							reference: 'mount',
							type: 'toMany',
							mount: 'mount',
							fields: ['id'],
							other: 's-1',
							otherFields: ['foo'],
						},
					],
				}),
				{
					adapter: adapter3,
				},
			),
		);
	});

	describe('toGraphQL', function () {
		it('should properly generate graphql', function () {
			const graphql = new Graphql(env, {
				query: {
					entry: {
						schema: 's-1',
					},
					singleEntry: {
						schema: 's-3',
						single: true,
					},
				},
				customTypes: {
					Date: null, // doesn't matter
				},
			});

			expect(graphql.toString()).to.equal(
				`scalar Date
type s1 {
	foo: ID!
	bar: Float
}
type s2 {
	hello: ID!
	world: Float
}
type s3 {
	id: ID!
	otherId: String!
	parent(eins: String, zwei: Float): s2
	mount: [s1]
}
type Query {
	entry(foo: String!): [s1]
	singleEntry(id: String!): s3
}`,
			);
		});
	});

	describe('toResolvers', function () {
		it('should properly define needed resolvers', async function () {
			const graphql = new Graphql(env, {
				query: {
					entry: {
						schema: 's-1',
					},
					singleEntry: {
						schema: 's-3',
						single: true,
					},
				},
				customTypes: {
					Date: null, // doesn't matter
				},
			});

			const resolvers = graphql.toResolvers();

			expect(Object.keys(resolvers)).to.deep.equal(['s3', 'Query']);

			expect(resolvers['s1']).to.equal(undefined);

			expect(Object.keys(resolvers['s3'])).to.deep.equal([
				'parent',
				'mount',
			]);

			expect(Object.keys(resolvers['Query'])).to.deep.equal([
				'entry',
				'singleEntry',
			]);

			const read1 = stub(adapter1, 'read').resolves([
				{
					bar: 1.1,
					foo: 'eins',
				},
			]);

			expect(
				await resolvers['Query']['entry']({}, {}, callCtx),
			).to.deep.equal([
				{
					bar: 1.1,
					foo: 'eins',
				},
			]);
			// the context the server hands the resolver is what the service gets
			expect(read1.getCall(0).args[0]).to.equal(callCtx);
			expect(read1.getCall(0).args[1]).to.deep.equal({
				select: {
					models: [
						{
							name: 's-1',
							fields: [
								{
									path: 'foo',
									type: 'string',
								},
								{
									path: 'bar',
									type: 'number',
								},
							],
						},
					],
				},
			});
			read1.restore();

			const read2 = stub(adapter3, 'read').resolves([
				{
					id: 'fier',
					otherId: 'funf',
				},
			]);

			expect(
				await resolvers['Query']['singleEntry']({}, {}, callCtx),
			).to.deep.equal({
				id: 'fier',
				otherId: 'funf',
			});
			expect(read2.getCall(0).args[1]).to.deep.equal({
				select: {
					models: [
						{
							name: 's-3',
							fields: [
								{
									path: 'id',
									type: 'string',
								},
								{
									path: 'otherId',
									type: 'string',
								},
							],
						},
					],
				},
			});
			read2.restore();

			const read3 = stub(adapter2, 'read').resolves([
				{
					hello: 'zwei',
					world: 1.2,
				},
			]);

			expect(
				await resolvers['s3']['parent']({otherId: 'zwei'}, {}, callCtx),
			).to.deep.equal({
				hello: 'zwei',
				world: 1.2,
			});
			expect(read3.getCall(0).args[1]).to.deep.equal({
				select: {
					models: [
						{
							name: 's-2',
							fields: [
								{
									path: 'hello',
									type: 'string',
								},
								{
									path: 'world',
									type: 'number',
								},
							],
						},
					],
				},
				where: {
					conditions: [
						{
							series: 's-2',
							path: 'hello',
							operator: 'in',
							value: ['zwei'],
						},
					],
				},
			});
			read3.restore();

			const read4 = stub(adapter1, 'read').resolves([
				{
					bar: 1.1,
					foo: 'eins',
				},
			]);

			expect(
				await resolvers['s3']['mount']({id: 'eins'}, {}, callCtx),
			).to.deep.equal([
				{
					bar: 1.1,
					foo: 'eins',
				},
			]);
			expect(read4.getCall(0).args[1]).to.deep.equal({
				select: {
					models: [
						{
							name: 's-1',
							fields: [
								{
									path: 'foo',
									type: 'string',
								},
								{
									path: 'bar',
									type: 'number',
								},
							],
						},
					],
				},
				where: {
					conditions: [
						{
							series: 's-1',
							path: 'foo',
							operator: 'in',
							value: ['eins'],
						},
					],
				},
			});
		});
	});

	describe('apollo server', function () {
		let server;

		beforeEach(function () {
			const graphql = new Graphql(env, {
				query: {
					entry: {
						schema: 's-1',
					},
					singleEntry: {
						schema: 's-3',
						single: true,
					},
				},
				customTypes: {
					Date: null, // doesn't matter
				},
			});

			server = new ApolloServer<ServiceContextInterface>({
				typeDefs: graphql.toString(),
				resolvers: graphql.toResolvers(),
				// plugins
			});
		});

		it('should work for single', async function () {
			const read1 = stub(adapter1, 'read').resolves([
				{
					bar: 1.1,
					foo: 'fier',
				},
			]);

			const read2 = stub(adapter2, 'read').resolves([
				{
					hello: 'funf',
					world: 1.2,
				},
			]);

			const read3 = stub(adapter3, 'read').resolves([
				{
					id: 'fier',
					otherId: 'funf',
				},
			]);

			const response = await server.executeOperation(
				{
					query: `query Search($id: String!) { 
                    singleEntry(id: $id) {
                        id,
						otherId,
						parent {
							hello,
							world
						},
						mount {
							foo,
							bar
						}
                    }
                }`,
					variables: {id: 'someId'},
				},
				{
					contextValue: callCtx,
				},
			);

			assert(response.body.kind === 'single');

			// apollo hands the nested resolvers a copy of our context, so check what it carries
			expect(read1.getCall(0).args[0].hasPermission).to.equal(
				callCtx.hasPermission,
			);
			expect(read2.getCall(0).args[0].hasPermission).to.equal(
				callCtx.hasPermission,
			);
			expect(read3.getCall(0).args[0].hasPermission).to.equal(
				callCtx.hasPermission,
			);
			expect(response.body.singleResult.data.singleEntry).to.deep.equal({
				id: 'fier',
				otherId: 'funf',
				parent: {hello: 'funf', world: 1.2},
				mount: [{foo: 'fier', bar: 1.1}],
			});

			expect(read1.getCall(0).args[1]).to.deep.equal({
				select: {
					models: [
						{
							name: 's-1',
							fields: [
								{
									path: 'foo',
									type: 'string',
								},
								{
									path: 'bar',
									type: 'number',
								},
							],
						},
					],
				},
				where: {
					conditions: [
						{
							series: 's-1',
							path: 'foo',
							operator: 'in',
							value: ['fier'],
						},
					],
				},
			});

			expect(read2.getCall(0).args[1]).to.deep.equal({
				select: {
					models: [
						{
							name: 's-2',
							fields: [
								{
									path: 'hello',
									type: 'string',
								},
								{
									path: 'world',
									type: 'number',
								},
							],
						},
					],
				},
				where: {
					conditions: [
						{
							series: 's-2',
							path: 'hello',
							operator: 'in',
							value: ['funf'],
						},
					],
				},
			});

			expect(read3.getCall(0).args[1]).to.deep.equal({
				select: {
					models: [
						{
							name: 's-3',
							fields: [
								{
									path: 'id',
									type: 'string',
								},
								{
									path: 'otherId',
									type: 'string',
								},
							],
						},
					],
				},
				where: {
					conditions: [
						{
							series: 's-3',
							path: 'id',
							operator: 'eq',
							value: 'someId',
						},
					],
				},
			});
		});

		it('should work for multiple', async function () {
			const read1 = stub(adapter1, 'read').resolves([
				{
					bar: 1.1,
					foo: 'eins',
				},
			]);

			const response = await server.executeOperation(
				{
					query: `query Search($id: String!) { 
                    entry(foo: $id) {
                        foo,
						bar
                    }
                }`,
					variables: {id: 'someId'},
				},
				{
					contextValue: callCtx,
				},
			);

			assert(response.body.kind === 'single');
			expect(response.body.singleResult.data.entry).to.deep.equal([
				{
					bar: 1.1,
					foo: 'eins',
				},
			]);

			expect(read1.getCall(0).args[1]).to.deep.equal({
				select: {
					models: [
						{
							name: 's-1',
							fields: [
								{
									path: 'foo',
									type: 'string',
								},
								{
									path: 'bar',
									type: 'number',
								},
							],
						},
					],
				},
				where: {
					conditions: [
						{
							series: 's-1',
							path: 'foo',
							operator: 'eq',
							value: 'someId',
						},
					],
				},
			});
		});
	});

	describe('nested mounts', function () {
		let adapter4: ServiceAdapterInterface;
		let graphql: Graphql;

		beforeEach(function () {
			adapter4 = {
				async create() {
					return [];
				},
				async read() {
					return [];
				},
				async update() {
					return [];
				},
				async delete() {
					return 0;
				},
			};

			env.addService(
				new Service(
					new Model(modelCtx, {
						reference: 's-4',
						info: {
							id: {
								primary: true,
								type: 'string',
							},
							otherId: {
								type: 'string',
							},
							note: {
								type: 'string',
							},
							parent: {
								type: 'object',
							},
						},
						structure: [
							{
								path: 'id',
								ref: 'id',
							},
							{
								path: 'otherId',
								ref: 'otherId',
							},
							{
								path: 'info.note',
								ref: 'note',
							},
							{
								path: 'info.parent',
								ref: 'parent',
							},
						],
						relationships: [
							{
								reference: 'parent',
								type: 'toOne',
								mount: 'parent',
								fields: ['otherId'],
								other: 's-2',
								otherFields: ['hello'],
							},
						],
					}),
					{
						adapter: adapter4,
					},
				),
			);

			graphql = new Graphql(env, {
				query: {
					thing: {
						schema: 's-4',
						single: true,
					},
				},
			});
		});

		it('should put the resolver on the nested type', function () {
			const res = graphql.toResolvers();

			expect(Object.keys(res['s4'])).to.deep.equal(['info']);
			expect(Object.keys(res['s4Info'])).to.deep.equal(['parent']);
		});

		it('should join from the record the nested object came from', async function () {
			stub(adapter4, 'read').resolves([
				{
					id: 'a',
					otherId: 'b',
					info: {
						note: 'n',
					},
				},
			]);
			const read2 = stub(adapter2, 'read').resolves([
				{
					hello: 'b',
					world: 1.5,
				},
			]);

			const server = new ApolloServer<ServiceContextInterface>({
				typeDefs: graphql.toString(),
				resolvers: graphql.toResolvers(),
			});

			const response = await server.executeOperation(
				{
					query: `query Thing($id: String!) {
						thing(id: $id) {
							id,
							info {
								note,
								parent {
									hello,
									world
								}
							}
						}
					}`,
					variables: {
						id: 'a',
					},
				},
				{
					contextValue: callCtx,
				},
			);

			assert(response.body.kind === 'single');
			expect(response.body.singleResult.errors).to.equal(undefined);
			expect(response.body.singleResult.data).to.deep.equal({
				thing: {
					id: 'a',
					info: {
						note: 'n',
						parent: {
							hello: 'b',
							world: 1.5,
						},
					},
				},
			});
			expect(read2.getCall(0).args[1].where).to.deep.equal({
				conditions: [
					{
						series: 's-2',
						path: 'hello',
						operator: 'in',
						value: ['b'],
					},
				],
			});
		});
	});

	describe('mounts in a list', function () {
		let adapter5: ServiceAdapterInterface;
		let graphql: Graphql;

		beforeEach(function () {
			adapter5 = {
				async create() {
					return [];
				},
				async read() {
					return [];
				},
				async update() {
					return [];
				},
				async delete() {
					return 0;
				},
			};

			env.addService(
				new Service(
					new Model(modelCtx, {
						reference: 's-5',
						info: {
							id: {
								primary: true,
								type: 'string',
							},
							otherId: {
								type: 'string',
							},
							parent: {
								type: 'object',
							},
							partId: {
								type: 'string',
							},
							entries: {
								type: 'object',
							},
						},
						structure: [
							{
								path: 'id',
								ref: 'id',
							},
							{
								path: 'items[].otherId',
								ref: 'otherId',
							},
							{
								path: 'items[].parent',
								ref: 'parent',
							},
							{
								path: 'items[].parts[].id',
								ref: 'partId',
							},
							{
								path: 'items[].parts[].entries',
								ref: 'entries',
							},
						],
						relationships: [
							{
								reference: 'parent',
								type: 'toOne',
								mount: 'parent',
								fields: ['otherId'],
								other: 's-2',
								otherFields: ['hello'],
							},
							{
								reference: 'entries',
								type: 'toMany',
								mount: 'entries',
								fields: ['partId'],
								other: 's-1',
								otherFields: ['foo'],
							},
						],
					}),
					{
						adapter: adapter5,
					},
				),
			);

			graphql = new Graphql(env, {
				query: {
					thing: {
						schema: 's-5',
						single: true,
					},
				},
			});
		});

		async function runQuery(query: string) {
			const server = new ApolloServer<ServiceContextInterface>({
				typeDefs: graphql.toString(),
				resolvers: graphql.toResolvers(),
			});

			const response = await server.executeOperation(
				{
					query,
				},
				{
					contextValue: callCtx,
				},
			);

			assert(response.body.kind === 'single');
			expect(response.body.singleResult.errors).to.equal(undefined);

			return response.body.singleResult.data;
		}

		it('should write the list types', function () {
			const res = graphql.toString().includes(`type s5 {
	id: ID!
	items: [s5Items]
}
type s5Items {
	otherId: String
	parts: [s5ItemsParts]
	parent(eins: String, zwei: Float): s2
}
type s5ItemsParts {
	id: String
	entries: [s1]
}`);

			expect(res).to.equal(true);
		});

		it('should join each item with its own values', async function () {
			stub(adapter5, 'read').resolves([
				{
					id: 'a',
					items: [
						{
							otherId: 'x',
							parts: [
								{
									id: 'x-1',
								},
								{
									id: 'x-2',
								},
							],
						},
						{
							otherId: 'y',
							parts: [
								{
									id: 'y-1',
								},
							],
						},
					],
				},
			]);
			// echo the join values back, so a mixed up item shows in the result
			const read2 = stub(adapter2, 'read').callsFake(
				async (ctx, request) =>
					request.where.conditions[0]['value'].map((hello) => ({
						hello,
					})),
			);
			const read1 = stub(adapter1, 'read').callsFake(
				async (ctx, request) =>
					request.where.conditions[0]['value'].map((foo) => ({
						foo,
					})),
			);

			const res = await runQuery(`query {
				thing(id: "a") {
					items {
						parent {
							hello
						}
						parts {
							id
							entries {
								foo
							}
						}
					}
				}
			}`);

			expect(res).to.deep.equal({
				thing: {
					items: [
						{
							parent: {
								hello: 'x',
							},
							parts: [
								{
									id: 'x-1',
									entries: [
										{
											foo: 'x-1',
										},
									],
								},
								{
									id: 'x-2',
									entries: [
										{
											foo: 'x-2',
										},
									],
								},
							],
						},
						{
							parent: {
								hello: 'y',
							},
							parts: [
								{
									id: 'y-1',
									entries: [
										{
											foo: 'y-1',
										},
									],
								},
							],
						},
					],
				},
			});
			expect(read1.callCount).to.equal(1);
			expect(read2.callCount).to.equal(1);
		});

		it('should not select when an item has no join value', async function () {
			stub(adapter5, 'read').resolves([
				{
					id: 'a',
					items: [
						null,
						{
							parts: [{}],
						},
					],
				},
			]);
			const read1 = stub(adapter1, 'read').resolves([]);
			const read2 = stub(adapter2, 'read').resolves([]);

			const res = await runQuery(`query {
				thing(id: "a") {
					items {
						parent {
							hello
						}
						parts {
							entries {
								foo
							}
						}
					}
				}
			}`);

			expect(res).to.deep.equal({
				thing: {
					items: [
						null,
						{
							parent: null,
							parts: [
								{
									entries: [],
								},
							],
						},
					],
				},
			});
			expect(read1.callCount).to.equal(0);
			expect(read2.callCount).to.equal(0);
		});

		it('should resolve a missing list as null', async function () {
			stub(adapter5, 'read').resolves([
				{
					id: 'a',
				},
			]);

			const res = await runQuery(`query {
				thing(id: "a") {
					items {
						otherId
					}
				}
			}`);

			expect(res).to.deep.equal({
				thing: {
					items: null,
				},
			});
		});
	});

	describe('batching', function () {
		let resolver;
		let read2;

		beforeEach(function () {
			resolver = new Graphql(env, {
				query: {},
			}).toResolvers()['s3']['parent'];
			read2 = stub(adapter2, 'read').callsFake(async (ctx, request) =>
				request.where.conditions[0]['value'].map((hello) => ({
					hello,
				})),
			);
		});

		it('should share a read between parents', async function () {
			const res = await Promise.all(
				['a', 'b', 'a', null].map((otherId) =>
					resolver(
						{
							otherId,
						},
						{},
						callCtx,
					),
				),
			);

			expect(res).to.deep.equal([
				{
					hello: 'a',
				},
				{
					hello: 'b',
				},
				{
					hello: 'a',
				},
				undefined,
			]);
			expect(read2.callCount).to.equal(1);
			expect(read2.getCall(0).args[1].where).to.deep.equal({
				conditions: [
					{
						series: 's-2',
						path: 'hello',
						operator: 'in',
						value: ['a', 'b'],
					},
				],
			});
		});

		it('should not share a read between contexts', async function () {
			const otherCtx = Object.assign({}, callCtx);

			await Promise.all(
				[callCtx, otherCtx].map((ctx) =>
					resolver(
						{
							otherId: 'a',
						},
						{},
						ctx,
					),
				),
			);

			const res = read2.getCalls().map((call) => call.args[0]);

			expect(res.length).to.equal(2);
			expect(res[0]).to.equal(callCtx);
			expect(res[1]).to.equal(otherCtx);
		});

		it('should read again for a later call', async function () {
			const src = {
				otherId: 'a',
			};

			await resolver(src, {}, callCtx);
			await resolver(src, {}, callCtx);

			expect(read2.callCount).to.equal(2);
		});

		it('should work without a context', async function () {
			const res = await resolver(
				{
					otherId: 'a',
				},
				{},
				undefined,
			);

			expect(res).to.deep.equal({
				hello: 'a',
			});
		});

		it('should read once for each parent with actions', async function () {
			await Promise.all(
				['a', 'b'].map((otherId) =>
					resolver(
						{
							otherId,
						},
						{
							eins: 'x',
						},
						callCtx,
					),
				),
			);

			const res = read2.getCalls().map((call) => call.args[2]);

			expect(res).to.deep.equal([
				{
					eins: 'x',
				},
				{
					eins: 'x',
				},
			]);
		});

		it('should fail every parent of a failed read', async function () {
			read2.rejects(new Error('storage is down'));

			const res = await Promise.allSettled(
				['a', 'b'].map((otherId) =>
					resolver(
						{
							otherId,
						},
						{},
						callCtx,
					),
				),
			);

			expect(res.map(({status}) => status)).to.deep.equal([
				'rejected',
				'rejected',
			]);
		});
	});

	describe('external paths', function () {
		let adapter6: ServiceAdapterInterface;
		let graphql: Graphql;
		let server: ApolloServer<ServiceContextInterface>;

		beforeEach(function () {
			const ctx = new ModelContext(
				hooks,
				new Converter({
					string: {
						number: (v: string) => parseInt(v),
					},
					number: {
						string: (v: number) => v.toString(),
					},
				}),
			);

			adapter6 = {
				async create() {
					return [];
				},
				async read() {
					return [];
				},
				async update() {
					return [];
				},
				async delete() {
					return 0;
				},
			};

			env.addService(
				new Service(
					new Model(ctx, {
						reference: 's-6',
						info: {
							id: {
								primary: true,
								type: 'string',
							},
							size: {
								type: 'number',
								external: 'string',
							},
							secret: {
								type: 'string',
							},
							otherId: {
								type: 'string',
							},
							parent: {
								type: 'object',
							},
							hidden: {
								type: 'object',
							},
						},
						structure: {
							id: 'id',
							size: 'size',
							secret: 'secret',
							items: [
								{
									otherId: 'otherId',
									parent: 'parent',
								},
							],
							hidden: 'hidden',
						},
						external: {
							info: {
								key: 'id',
								label: 'size',
							},
							lines: [
								{
									author: 'parent',
								},
							],
						},
						relationships: [
							{
								reference: 'parent',
								type: 'toOne',
								mount: 'parent',
								fields: ['otherId'],
								other: 's-6',
								otherFields: ['id'],
							},
							{
								reference: 'hidden',
								type: 'toOne',
								mount: 'hidden',
								fields: ['secret'],
								other: 's-2',
								otherFields: ['hello'],
							},
						],
					}),
					{
						adapter: adapter6,
					},
				),
			);

			graphql = new Graphql(env, {
				query: {
					thing: {
						schema: 's-6',
						single: true,
						filters: ['size'],
					},
				},
			});

			server = new ApolloServer<ServiceContextInterface>({
				typeDefs: graphql.toString(),
				resolvers: graphql.toResolvers(),
			});
		});

		it('should write the external fields and types', function () {
			const res = graphql.toString();

			expect(
				res.includes(`type s6 {
	info: s6Info
	lines: [s6Lines]
}
type s6Info {
	key: ID!
	label: String
}
type s6Lines {
	author: s6
}`),
			).to.equal(true);
			expect(
				res.includes('thing(id: String!, size: String): s6'),
			).to.equal(true);
		});

		it('should query and join using the internal values', async function () {
			const read = stub(adapter6, 'read').callsFake(
				async (ctx, request) => {
					const operator = request.where.conditions[0]['operator'];
					const value = request.where.conditions[0]['value'];

					// otherId isn't external, but the join still needs it
					if (operator === 'eq') {
						return [
							{
								id: value,
								size: 12,
								items: [
									{
										otherId: 'b',
									},
									{
										otherId: 'c',
									},
								],
							},
						];
					} else {
						return value.map((id) => ({
							id,
							size: 1,
						}));
					}
				},
			);

			const response = await server.executeOperation(
				{
					query: `query {
						thing(id: "a", size: "12") {
							info {
								key
								label
							}
							lines {
								author {
									info {
										key
										label
									}
									lines {
										author {
											info {
												key
											}
										}
									}
								}
							}
						}
					}`,
				},
				{
					contextValue: callCtx,
				},
			);

			assert(response.body.kind === 'single');
			expect(response.body.singleResult.errors).to.equal(undefined);
			expect(response.body.singleResult.data).to.deep.equal({
				thing: {
					info: {
						key: 'a',
						label: '12',
					},
					lines: [
						{
							author: {
								info: {
									key: 'b',
									label: '1',
								},
								lines: null,
							},
						},
						{
							author: {
								info: {
									key: 'c',
									label: '1',
								},
								lines: null,
							},
						},
					],
				},
			});
			expect(read.getCall(0).args[1].where).to.deep.equal({
				conditions: [
					{
						series: 's-6',
						path: 'id',
						operator: 'eq',
						value: 'a',
					},
					{
						series: 's-6',
						path: 'size',
						operator: 'eq',
						value: 12,
					},
				],
			});
		});
	});

	describe('json fields', function () {
		let adapter7: ServiceAdapterInterface;
		let graphql: Graphql;

		beforeEach(function () {
			adapter7 = {
				async create() {
					return [];
				},
				async read() {
					return [];
				},
				async update() {
					return [];
				},
				async delete() {
					return 0;
				},
			};

			env.addService(
				new Service(
					new Model(modelCtx, {
						reference: 's-7',
						info: {
							id: {
								primary: true,
								type: 'string',
							},
							settings: {
								type: 'object',
							},
							tags: {
								type: 'json',
							},
						},
						structure: {
							id: 'id',
							settings: 'settings',
							tags: 'tags',
						},
					}),
					{
						adapter: adapter7,
					},
				),
			);

			graphql = new Graphql(env, {
				query: {
					thing: {
						schema: 's-7',
						single: true,
						filters: ['settings'],
					},
				},
				customTypes: {
					JSON: null, // already declared for us, so it can't show up twice
				},
			});
		});

		it('should declare the scalar once', function () {
			const res = graphql.toString();

			expect(res.split('scalar JSON').length).to.equal(2);
			expect(graphql.toString()).to.equal(res);
			expect(
				res.includes(`type s7 {
	id: ID!
	settings: JSON
	tags: JSON
}`),
			).to.equal(true);
		});

		it('should pass the values through', async function () {
			const read = stub(adapter7, 'read').resolves([
				{
					id: 'a',
					settings: {
						deep: {
							value: 1,
						},
					},
					tags: ['b', 2],
				},
			]);
			const server = new ApolloServer<ServiceContextInterface>({
				typeDefs: graphql.toString(),
				resolvers: graphql.toResolvers(),
			});

			const response = await server.executeOperation(
				{
					query: `query {
						thing(id: "a", settings: {on: true}) {
							settings
							tags
						}
					}`,
				},
				{
					contextValue: callCtx,
				},
			);

			assert(response.body.kind === 'single');
			expect(response.body.singleResult.errors).to.equal(undefined);
			expect(response.body.singleResult.data).to.deep.equal({
				thing: {
					settings: {
						deep: {
							value: 1,
						},
					},
					tags: ['b', 2],
				},
			});
			expect(
				read.getCall(0).args[1].where.conditions[1]['value']['on'],
			).to.equal(true);
		});
	});

	describe('timestamp fields', function () {
		let adapter9: ServiceAdapterInterface;
		let graphql: Graphql;

		beforeEach(function () {
			adapter9 = {
				async create() {
					return [];
				},
				async read() {
					return [];
				},
				async update() {
					return [];
				},
				async delete() {
					return 0;
				},
			};

			env.addService(
				new Service(
					new Model(modelCtx, {
						reference: 's-9',
						info: {
							id: {
								primary: true,
								type: 'string',
							},
							createdAt: {
								type: 'timestamp_ms',
							},
							seenAt: {
								type: 'timestamp_s',
							},
							hiddenAt: {
								type: 'timestamp_s',
							},
						},
						structure: {
							id: 'id',
							createdAt: 'createdAt',
							seenAt: 'seenAt',
							hiddenAt: 'hiddenAt',
						},
						external: {
							id: 'id',
							createdAt: 'createdAt',
							seenAt: 'seenAt',
						},
					}),
					{
						adapter: adapter9,
					},
				),
			);

			graphql = new Graphql(env, {
				query: {
					thing: {
						schema: 's-9',
						single: true,
						filters: ['createdAt', 'seenAt', 'hiddenAt'],
					},
				},
			});
		});

		async function run(date: string) {
			const server = new ApolloServer<ServiceContextInterface>({
				typeDefs: graphql.toString(),
				resolvers: graphql.toResolvers(),
			});

			const response = await server.executeOperation(
				{
					query: `query {
						thing(id: "a", createdAt: "${date}", seenAt: "${date}", hiddenAt: "${date}") {
							createdAt
							seenAt
						}
					}`,
				},
				{
					contextValue: callCtx,
				},
			);

			assert(response.body.kind === 'single');

			return response.body.singleResult;
		}

		it('should be strings', function () {
			const res = graphql.toString();

			expect(
				res.includes(`type s9 {
	id: ID!
	createdAt: String
	seenAt: String
}`),
			).to.equal(true);
		});

		it('should convert filters and results', async function () {
			const read = stub(adapter9, 'read').resolves([
				{
					id: 'a',
					createdAt: 1704153600000,
					seenAt: 1704153600,
				},
			]);
			const res = await run('2024-01-02');

			expect(res.errors).to.equal(undefined);
			expect(res.data).to.deep.equal({
				thing: {
					createdAt: '2024-01-02T00:00:00.000Z',
					seenAt: '2024-01-02T00:00:00.000Z',
				},
			});
			expect(
				read
					.getCall(0)
					.args[1].where.conditions.map((condition) => condition['value']),
			).to.deep.equal(['a', 1704153600000, 1704153600, 1704153600]);
		});

		it('should fail on a filter that is not a time', async function () {
			const read = stub(adapter9, 'read').resolves([]);
			const res = await run('yesterday');

			expect(res.errors.length).to.equal(1);
			expect(read.callCount).to.equal(0);
		});
	});

	describe('isMany fields', function () {
		let adapter8: ServiceAdapterInterface;
		let graphql: Graphql;

		beforeEach(function () {
			adapter8 = {
				async create() {
					return [];
				},
				async read() {
					return [];
				},
				async update() {
					return [];
				},
				async delete() {
					return 0;
				},
			};

			env.addService(
				new Service(
					new Model(modelCtx, {
						reference: 's-8',
						info: {
							id: {
								primary: true,
								type: 'string',
							},
							tags: {
								type: 'string',
								isMany: true,
							},
							scores: {
								type: 'number',
								isMany: true,
								need: FieldNeed.required,
							},
							labels: {
								type: 'string',
								isMany: true,
							},
							names: {
								type: 'string',
								isMany: true,
							},
						},
						structure: [
							{
								path: 'id',
								ref: 'id',
							},
							{
								path: 'tags',
								ref: 'tags',
							},
							{
								path: 'scores',
								ref: 'scores',
							},
							{
								path: 'labels[]',
								ref: 'labels',
							},
							{
								path: 'items[].names',
								ref: 'names',
							},
						],
					}),
					{
						adapter: adapter8,
					},
				),
			);

			graphql = new Graphql(env, {
				query: {
					thing: {
						schema: 's-8',
						single: true,
						filters: ['tags'],
					},
				},
			});
		});

		it('should write them as lists', function () {
			const res = graphql.toString();

			expect(
				res.includes(`type s8 {
	id: ID!
	tags: [String]
	scores: [Float]!
	labels: [String]
	items: [s8Items]
}
type s8Items {
	names: [String]
}`),
			).to.equal(true);
			expect(
				res.includes('thing(id: String!, tags: [String]): s8'),
			).to.equal(true);
		});

		it('should return the whole list', async function () {
			stub(adapter8, 'read').resolves([
				{
					id: 'a',
					tags: ['b', 'c'],
					scores: [1, 2.5],
					labels: ['d'],
					items: [
						{
							names: ['e', 'f'],
						},
					],
				},
			]);
			const server = new ApolloServer<ServiceContextInterface>({
				typeDefs: graphql.toString(),
				resolvers: graphql.toResolvers(),
			});

			const response = await server.executeOperation(
				{
					query: `query {
						thing(id: "a") {
							tags
							scores
							labels
							items {
								names
							}
						}
					}`,
				},
				{
					contextValue: callCtx,
				},
			);

			assert(response.body.kind === 'single');
			expect(response.body.singleResult.errors).to.equal(undefined);
			expect(response.body.singleResult.data).to.deep.equal({
				thing: {
					tags: ['b', 'c'],
					scores: [1, 2.5],
					labels: ['d'],
					items: [
						{
							names: ['e', 'f'],
						},
					],
				},
			});
		});
	});

	describe('filters', function () {
		let graphql: Graphql;

		beforeEach(function () {
			graphql = new Graphql(env, {
				query: {
					entries: {
						schema: 's-1',
						filters: ['bar'],
					},
				},
			});
		});

		it('should add the filters as optional args', function () {
			const res = graphql
				.toString()
				.includes('entries(foo: String!, bar: Float): [s1]');

			expect(res).to.equal(true);
		});

		it('should filter on the args that are passed', async function () {
			const read1 = stub(adapter1, 'read').resolves([]);
			const resolvers = graphql.toResolvers();

			await resolvers['Query']['entries'](
				{},
				{
					foo: 'x',
					bar: 1.5,
				},
				callCtx,
			);
			await resolvers['Query']['entries'](
				{},
				{
					foo: 'x',
				},
				callCtx,
			);

			expect(read1.getCall(0).args[1].where).to.deep.equal({
				conditions: [
					{
						series: 's-1',
						path: 'foo',
						operator: 'eq',
						value: 'x',
					},
					{
						series: 's-1',
						path: 'bar',
						operator: 'eq',
						value: 1.5,
					},
				],
			});
			expect(read1.getCall(1).args[1].where).to.deep.equal({
				conditions: [
					{
						series: 's-1',
						path: 'foo',
						operator: 'eq',
						value: 'x',
					},
				],
			});
		});

		it('should run the onDeflate hook on the args', async function () {
			const read1 = stub(adapter1, 'read').resolves([]);
			env.getService('s-1').hooks.onDeflate = (_, datum) => {
				if (datum.bar) {
					datum.bar = <number>datum.bar * 100;
				}
			};

			await graphql.toResolvers()['Query']['entries'](
				{},
				{
					foo: 'x',
					bar: 1.5,
				},
				callCtx,
			);

			const res = read1
				.getCall(0)
				.args[1].where.conditions.map((condition) => condition['value']);

			expect(res).to.deep.equal(['x', 150]);
		});

		it('should compare a list that is stored as one value', async function () {
			env.addService(
				new Service(
					new Model(modelCtx, {
						reference: 's-10',
						info: {
							id: {
								primary: true,
								type: 'string',
							},
							tags: {
								type: 'json',
								storage: 'string',
								isMany: true,
							},
						},
						structure: {
							id: 'id',
							tags: 'tags',
						},
						storage: {
							id: 'id',
							tags: 'tags',
						},
					}),
					{
						adapter: adapter1,
					},
				),
			);
			const read1 = stub(adapter1, 'read').resolves([]);
			const resolvers = new Graphql(env, {
				query: {
					things: {
						schema: 's-10',
						filters: ['tags'],
					},
				},
			}).toResolvers();

			await resolvers['Query']['things'](
				{},
				{
					tags: ['a', 'b'],
				},
				callCtx,
			);

			const res = read1.getCall(0).args[1].where;

			expect(res).to.deep.equal({
				conditions: [
					{
						series: 's-10',
						path: 'tags',
						operator: 'eq',
						value: '["a","b"]',
					},
				],
			});
		});

		it('should match any value of a list', async function () {
			env.addService(
				new Service(
					new Model(modelCtx, {
						reference: 's-9',
						info: {
							id: {
								primary: true,
								type: 'string',
							},
							tags: {
								type: 'string',
								isMany: true,
							},
							label: {
								type: 'string',
							},
						},
						structure: [
							{
								path: 'id',
								ref: 'id',
							},
							{
								path: 'tags',
								ref: 'tags',
							},
							{
								path: 'items[].label',
								ref: 'label',
							},
						],
					}),
					{
						adapter: adapter1,
					},
				),
			);
			const read1 = stub(adapter1, 'read').resolves([]);
			const resolvers = new Graphql(env, {
				query: {
					things: {
						schema: 's-9',
						filters: ['tags', 'label'],
					},
				},
			}).toResolvers();

			await resolvers['Query']['things'](
				{},
				{
					tags: ['a', 'b'],
					label: 'blue',
				},
				callCtx,
			);

			const res = read1.getCall(0).args[1].where;

			expect(res).to.deep.equal({
				conditions: [
					{
						series: 's-9',
						path: 'tags',
						operator: 'in',
						value: ['a', 'b'],
					},
					{
						series: 's-9',
						path: 'items[].label',
						operator: 'eq',
						value: 'blue',
					},
				],
			});
		});

		it('should throw on a field the model does not have', function () {
			const res = [];
			const broken = new Graphql(env, {
				query: {
					entries: {
						schema: 's-1',
						filters: ['unknown'],
					},
				},
			});

			for (const method of ['toString', 'toResolvers']) {
				try {
					broken[method]();
				} catch (ex) {
					res.push((<ContextualError>ex).contexts[0].code);
				}
			}

			expect(res).to.deep.equal([
				'BM_MODELING_SERVICES_FILTER',
				'BM_MODELING_SERVICES_FILTER',
			]);
		});
	});

	describe('mount filters', function () {
		let graphql: Graphql;
		let read1;
		let read2;

		beforeEach(function () {
			graphql = new Graphql(env, {
				query: {},
				mounts: {
					's-3': {
						mount: {
							filters: ['bar'],
						},
						parent: {
							filters: ['world'],
						},
					},
				},
			});
			read1 = stub(adapter1, 'read').callsFake(async (ctx, request) =>
				selectRows(
					[
						{
							foo: 'a',
							bar: 1,
						},
						{
							foo: 'a',
							bar: 2,
						},
						{
							foo: 'b',
							bar: 1,
						},
						{
							foo: 'b',
						},
					],
					request,
				),
			);
			read2 = stub(adapter2, 'read').resolves([]);
		});

		it('should add the filters before the actions', function () {
			const res = graphql.toString();

			expect(
				res.includes(`	parent(world: Float, eins: String, zwei: Float): s2
	mount(bar: Float): [s1]
`),
			).to.equal(true);
		});

		it('should share a read when the filters are the same', async function () {
			const resolver = graphql.toResolvers()['s3']['mount'];

			const res = await Promise.all(
				['a', 'b'].map((id) =>
					resolver(
						{
							id,
						},
						{
							bar: 1,
						},
						callCtx,
					),
				),
			);

			expect(res).to.deep.equal([
				[
					{
						foo: 'a',
						bar: 1,
					},
				],
				[
					{
						foo: 'b',
						bar: 1,
					},
				],
			]);
			expect(read1.callCount).to.equal(1);
		});

		it('should keep different filters apart', async function () {
			const resolver = graphql.toResolvers()['s3']['mount'];

			// like aliases in one query: low: mount(bar: 1), high: mount(bar: 2)
			const res = await Promise.all(
				[
					{
						bar: 1,
					},
					{
						bar: 2,
					},
					{
						bar: null,
					},
					{},
				].map((args) =>
					resolver(
						{
							id: 'b',
						},
						args,
						callCtx,
					),
				),
			);

			expect(res).to.deep.equal([
				[
					{
						foo: 'b',
						bar: 1,
					},
				],
				[],
				[
					{
						foo: 'b',
					},
				],
				[
					{
						foo: 'b',
						bar: 1,
					},
					{
						foo: 'b',
					},
				],
			]);
			expect(read1.callCount).to.equal(4);
		});

		it('should filter along with an action', async function () {
			const resolver = graphql.toResolvers()['s3']['parent'];

			await resolver(
				{
					otherId: 'a',
				},
				{
					world: 5,
					eins: 'x',
				},
				callCtx,
			);

			const res = read2.getCall(0).args;

			expect(res[1].where).to.deep.equal({
				conditions: [
					{
						conditions: [
							{
								series: 's-2',
								path: 'hello',
								operator: 'in',
								value: ['a'],
							},
						],
					},
					{
						conditions: [
							{
								series: 's-2',
								path: 'world',
								operator: 'eq',
								value: 5,
							},
						],
					},
				],
			});
			expect(res[2]).to.deep.equal({
				eins: 'x',
			});
		});

		it('should throw on settings that do not match the models', function () {
			const res = [];

			for (const mounts of [
				{
					unknown: {
						mount: {
							filters: ['bar'],
						},
					},
				},
				{
					's-3': {
						unknown: {
							filters: ['bar'],
						},
					},
				},
				{
					's-3': {
						mount: {
							filters: ['unknown'],
						},
					},
				},
			]) {
				const broken = new Graphql(env, {
					query: {},
					mounts,
				});

				for (const method of ['toString', 'toResolvers']) {
					try {
						broken[method]();
					} catch (ex) {
						res.push((<ContextualError>ex).contexts[0].code);
					}
				}
			}

			expect(res).to.deep.equal([
				'BM_MODELING_SERVICES_MOUNT',
				'BM_MODELING_SERVICES_MOUNT',
				'BM_MODELING_SERVICES_MOUNT',
				'BM_MODELING_SERVICES_MOUNT',
				'BM_MODELING_SERVICES_FILTER',
				'BM_MODELING_SERVICES_FILTER',
			]);
		});
	});
});
