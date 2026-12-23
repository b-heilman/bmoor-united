import {ApolloServer} from '@apollo/server';
import {strict as assert} from 'assert';
import {expect} from 'chai';
import {stub} from 'sinon';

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
	parent(hello: String, eins: String, zwei: Float): s2
	mount(foo: String): [s1]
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
								{
									path: 'mount',
									type: 'object',
									isMany: true,
								},
								{
									path: 'parent',
									type: 'object',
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
				await resolvers['s3']['parent']({otherId: 'funf'}, {}, callCtx),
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
							operator: 'eq',
							value: 'funf',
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
				await resolvers['s3']['mount']({id: 'fier'}, {}, callCtx),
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
							operator: 'eq',
							value: 'fier',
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
					foo: 'eins',
				},
			]);

			const read2 = stub(adapter2, 'read').resolves([
				{
					hello: 'zwei',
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
				parent: {hello: 'zwei', world: 1.2},
				mount: [{foo: 'eins', bar: 1.1}],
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
							operator: 'eq',
							value: 'fier',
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
							operator: 'eq',
							value: 'funf',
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
								{
									path: 'mount',
									type: 'object',
									isMany: true,
								},
								{
									path: 'parent',
									type: 'object',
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
						operator: 'eq',
						value: 'b',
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
	parent(hello: String, eins: String, zwei: Float): s2
}
type s5ItemsParts {
	id: String
	entries(foo: String): [s1]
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
			// echo the join value back, so a mixed up item shows in the result
			stub(adapter2, 'read').callsFake(async (ctx, request) => [
				{
					hello: request.where.conditions[0]['value'],
				},
			]);
			stub(adapter1, 'read').callsFake(async (ctx, request) => [
				{
					foo: request.where.conditions[0]['value'],
				},
			]);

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
	author(id: String): s6
}`),
			).to.equal(true);
			expect(
				res.includes('thing(id: String!, size: String): s6'),
			).to.equal(true);
		});

		it('should query and join using the internal values', async function () {
			const read = stub(adapter6, 'read').callsFake(
				async (ctx, request) => {
					const id = request.where.conditions[0]['value'];

					// otherId isn't external, but the join still needs it
					if (id === 'a') {
						return [
							{
								id,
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
						return [
							{
								id,
								size: 1,
							},
						];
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
	});
});
