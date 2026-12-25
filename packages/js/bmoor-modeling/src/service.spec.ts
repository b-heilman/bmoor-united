import {expect} from 'chai';
import {stub} from 'sinon';

import type {ContextualError} from '@bmoor/error';
import {Schema, SyntheticField, Validator} from '@bmoor/schema';

import {converter} from './converter.ts';
import {hooks} from './hooker.ts';
import {Model} from './model.ts';
import {ModelContext} from './model/context.ts';
import type {
	// ServiceExternalGenerics,
	ServiceInternalGenerics,
	ServiceStorageGenerics,
} from './service.interface.ts';
import {Service} from './service.ts';
import type {ServiceAdapterInterface} from './service/adapter.interface.ts';
import type {ServiceContextInterface} from './service/context.interface.ts';
import type {ServiceControllerInterface} from './service/controller.interface.ts';

describe('@bmoor-modeling::Service', function () {
	type InternalT = ServiceInternalGenerics;
	// type ExternalT = ServiceExternalGenerics;
	type StorageT = ServiceStorageGenerics;

	let adapter: ServiceAdapterInterface<StorageT>;
	let controller: ServiceControllerInterface<InternalT>;

	let responseData;
	let serverCtx;
	let callCtx: ServiceContextInterface = null;

	beforeEach(function () {
		serverCtx = new ModelContext(hooks, converter);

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
		controller = {
			async canCreate(ctx, datums) {
				return datums;
			},
			async canRead(ctx, datums) {
				return datums;
			},
			async canUpdate(ctx, datums) {
				return datums;
			},
			async canDelete(ctx, datums) {
				return datums;
			},
		};
		adapter = {
			async create() {
				return responseData;
			},
			async read() {
				return responseData;
			},
			async update() {
				return responseData;
			},
			async delete() {
				return responseData.length;
			},
		};

		responseData = [];
	});

	describe('::onCreate', function () {
		it('should work', function () {
			const service = new Service(
				new Model(serverCtx, {
					reference: 'junk',
					structure: {
						field1: 'f1',
						field2: 'f2',
						field3: 'f3',
					},
					info: {
						f1: {
							primary: true,
							type: 'string',
						},
						f2: {
							type: 'number',
						},
						f3: {
							type: 'string',
						},
					},
					hooks: {
						f2: {
							onCreate(value) {
								return value + '-2';
							},
						},
						f3: {
							onCreate() {
								return 1;
							},
						},
					},
				}),
				{
					adapter,
					controller,
				},
			);

			const res = service.onCreate(callCtx, {
				field1: 'v-1',
				field2: 'v-2',
			});

			expect(res).to.deep.equal({
				field1: 'v-1',
				field2: 'v-2-2',
				field3: 1,
			});
		});
	});

	describe('::onRead', function () {
		it('should work', function () {
			const service = new Service(
				new Model(serverCtx, {
					reference: 'junk',
					structure: {
						field1: 'f1',
						field2: 'f2',
						field3: 'f3',
					},
					info: {
						f1: {
							primary: true,
							type: 'string',
						},
						f2: {
							type: 'number',
						},
						f3: {
							type: 'string',
						},
					},
					hooks: {
						f2: {
							onRead(value) {
								return value + '-2';
							},
						},
						f3: {
							onRead() {
								return 1;
							},
						},
					},
				}),
				{
					adapter,
					controller,
				},
			);

			const res = service.onRead(callCtx, {
				field1: 'v-1',
				field2: 'v-2',
			});

			expect(res).to.deep.equal({
				field1: 'v-1',
				field2: 'v-2-2',
				field3: 1,
			});
		});
	});

	describe('::onUpdate', function () {
		it('should work', function () {
			const service = new Service(
				new Model(serverCtx, {
					reference: 'junk',
					structure: {
						field1: 'f1',
						field2: 'f2',
						field3: 'f3',
					},
					info: {
						f1: {
							primary: true,
							type: 'string',
						},
						f2: {
							type: 'number',
						},
						f3: {
							type: 'string',
						},
					},
					hooks: {
						f2: {
							onUpdate(value) {
								return value + '-2';
							},
						},
						f3: {
							onUpdate() {
								return 1;
							},
						},
					},
				}),
				{
					adapter,
					controller,
				},
			);

			const res = service.onUpdate(callCtx, {
				field1: 'v-1',
				field2: 'v-2',
			});

			expect(res).to.deep.equal({
				field1: 'v-1',
				field2: 'v-2-2',
				field3: 1,
			});
		});
	});

	describe('::onInflate', function () {
		it('should work', function () {
			const service = new Service(
				new Model(serverCtx, {
					reference: 'junk',
					structure: {
						field1: 'f1',
						field2: 'f2',
						field3: 'f3',
					},
					info: {
						f1: {
							primary: true,
							type: 'string',
						},
						f2: {
							type: 'number',
						},
						f3: {
							type: 'string',
						},
					},
					hooks: {
						f2: {
							onInflate(value) {
								return value + '-2';
							},
						},
						f3: {
							onInflate() {
								return 1;
							},
						},
					},
				}),
				{
					adapter,
					controller,
				},
			);

			const res = service.onInflate(callCtx, {
				field1: 'v-1',
				field2: 'v-2',
			});

			expect(res).to.deep.equal({
				field1: 'v-1',
				field2: 'v-2-2',
				field3: 1,
			});
		});
	});

	describe('::onDeflate', function () {
		it('should work', function () {
			const service = new Service(
				new Model(serverCtx, {
					reference: 'junk',
					structure: {
						field1: 'f1',
						field2: 'f2',
						field3: 'f3',
					},
					info: {
						f1: {
							primary: true,
							type: 'string',
						},
						f2: {
							type: 'number',
						},
						f3: {
							type: 'string',
						},
					},
					hooks: {
						f2: {
							onDeflate(value) {
								return value + '-2';
							},
						},
						f3: {
							onDeflate() {
								return 1;
							},
						},
					},
				}),
				{
					adapter,
					controller,
				},
			);

			const res = service.onDeflate(callCtx, {
				field1: 'v-1',
				field2: 'v-2',
			});

			expect(res).to.deep.equal({
				field1: 'v-1',
				field2: 'v-2-2',
				field3: 1,
			});
		});

		it('should run on every value that is searched for', async function () {
			const service = new Service(
				new Model(serverCtx, {
					reference: 'junk',
					structure: {
						id: 'id',
						email: 'email',
						tags: 'tags',
					},
					info: {
						id: {
							primary: true,
							type: 'string',
						},
						email: {
							type: 'string',
						},
						tags: {
							type: 'string',
							isMany: true,
						},
					},
					hooks: {
						tags: {
							onDeflate(tags: string[]) {
								if (tags) {
									return tags.map((tag) => tag.toLowerCase());
								} else {
									return undefined;
								}
							},
						},
					},
				}),
				{
					adapter,
				},
				{
					onDeflate(ctx, datum) {
						for (const key of ['id', 'email']) {
							if (datum[key]) {
								datum[key] = (<string>datum[key]).toLowerCase();
							}
						}
					},
				},
			);
			const read = stub(adapter, 'read').resolves([]);
			const update = stub(adapter, 'update').resolves([]);
			const remove = stub(adapter, 'delete').resolves(0);
			const ref = {
				id: 'A',
			};

			await service.read(callCtx, ref);
			await service.update(callCtx, [
				{
					ref,
					delta: {},
				},
			]);
			await service.delete(callCtx, [ref]);
			await service.select(callCtx, {
				params: {
					email: 'X@Y.Z',
				},
			});
			await service.select(callCtx, {
				where: {
					conditions: [
						{
							path: 'email',
							operator: 'in',
							value: ['X@Y.Z', 'B@Y.Z'],
						},
						{
							conditions: [
								{
									path: 'tags',
									operator: 'eq',
									value: 'Blue',
								},
							],
						},
					],
				},
			});

			const res = [
				read.getCall(0),
				update.getCall(0),
				remove.getCall(0),
				read.getCall(2),
			].map((call) => call.args[1].where.conditions[0]['value']);

			expect(res).to.deep.equal([['a'], 'a', ['a'], 'x@y.z']);
			expect(read.getCall(3).args[1].where).to.deep.equal({
				conditions: [
					{
						series: 'junk',
						path: 'email',
						operator: 'in',
						value: ['x@y.z', 'b@y.z'],
					},
					{
						conditions: [
							{
								series: 'junk',
								path: 'tags',
								operator: 'eq',
								value: 'blue',
							},
						],
					},
				],
			});
			// it's the caller's, so it stays the way it was
			expect(ref).to.deep.equal({
				id: 'A',
			});
		});
	});

	describe('crud methods', function () {
		describe('create', function () {
			it('should work without a validator', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							field1: 'f1',
							field3: 'f2',
						},
						info: {
							f1: {
								primary: true,
								type: 'string',
							},
							f2: {
								type: 'number',
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'create').resolves([
					{
						field1: 'foo',
						field3: 'bar',
					},
				]);

				const res = await service.create(callCtx, [
					{
						field1: 'val-1',
						field2: 'val-2',
					},
				]);

				expect(res).to.deep.equal([
					{
						field1: 'foo',
						field2: 'bar',
					},
				]);

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					model: {
						name: 'junk',
						fields: [
							{
								path: 'field1',
								type: 'string',
							},
							{
								path: 'field3',
								type: 'number',
							},
						],
					},
					params: [
						{
							field1: 'val-1',
							field3: 'val-2',
						},
					],
				});
			});

			it('should report the errors of every item', async function () {
				const myValidator = new Validator();
				const myStub = stub(myValidator, 'validateSchema');
				myStub.onFirstCall().resolves([]);
				myStub.onSecondCall().resolves([
					{
						field: 'field1',
						error: 'fail-whale',
					},
					{
						field: 'field2',
						error: 'fail-orca',
					},
				]);

				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							field1: 'f1',
							field3: 'f2',
						},
						info: {
							f1: {
								primary: true,
								type: 'string',
							},
							f2: {
								type: 'number',
							},
						},
					}),
					{
						adapter,
						controller,
						validator: myValidator,
					},
				);

				let res: ContextualError = null;
				try {
					await service.create(callCtx, [
						{
							f1: 'val-1',
							f2: 'val-2',
						},
						{
							f1: 'val-3',
							f2: 'val-4',
						},
					]);
				} catch (ex) {
					res = <ContextualError>ex;
				}

				expect(res.message).to.equal('validation failed');
				expect(res.contexts[0].code).to.equal('BM_MODELING_VALIDATION');
				expect(res.contexts[0].context).to.deep.equal({
					schema: 'junk',
					errors: [
						{
							field: 'field1',
							error: 'fail-whale',
						},
						{
							field: 'field2',
							error: 'fail-orca',
						},
					],
				});

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					f1: 'val-1',
					f2: 'val-2',
				});
			});

			it('should work with actions', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							field1: 'f1',
							field3: 'f2',
						},
						info: {
							f1: {
								primary: true,
								type: 'string',
							},
							f2: {
								type: 'json',
								storage: 'string',
							},
						},
						hooks: {
							f1: {
								onCreate(value) {
									return value + '-2';
								},
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'create').resolves([
					{
						field1: 'foo',
						field3: '{"a":"value"}',
					},
				]);

				const res = await service.create(callCtx, [
					{
						field1: 'helloWorld',
						field2: {
							foo: 'bar',
						},
					},
				]);

				expect(res).to.deep.equal([
					{
						field1: 'foo',
						field2: {
							a: 'value',
						},
					},
				]);

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					model: {
						name: 'junk',
						fields: [
							{
								path: 'field1',
								type: 'string',
							},
							{
								path: 'field3',
								type: 'string',
							},
						],
					},
					params: [
						{
							field1: 'helloWorld-2',
							field3: '{"foo":"bar"}',
						},
					],
				});
			});
		});

		describe('externalCreate', function () {
			it('should work with external and storage', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							struct1: 'f1',
							struct2: 'f2',
						},
						external: {
							data: {
								prop1: 'f1',
								prop2: 'f2',
							},
						},
						storage: {
							store1: 'f1',
							store2: 'f2',
						},
						info: {
							f1: {
								primary: true,
								type: 'string',
							},
							f2: {
								type: 'json',
								storage: 'string',
							},
						},
						hooks: {
							f1: {
								onCreate(value) {
									return value + '-2';
								},
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'create').resolves([
					{
						store1: 'foo',
						store2: '{"a":"value"}',
					},
				]);

				const res = await service.externalCreate(callCtx, [
					{
						data: {
							prop1: 'helloWorld',
							prop2: {foo: 'bar'},
						},
					},
				]);

				expect(res).to.deep.equal([
					{
						data: {
							prop1: 'foo',
							prop2: {
								a: 'value',
							},
						},
					},
				]);

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					model: {
						name: 'junk',
						fields: [
							{
								path: 'store1',
								type: 'string',
							},
							{
								path: 'store2',
								type: 'string',
							},
						],
					},
					params: [
						{
							store1: 'helloWorld-2',
							store2: '{"foo":"bar"}',
						},
					],
				});
			});
		});

		describe('read', function () {
			it('should work without a validator', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							field1: 'f1',
							field3: 'f2',
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								type: 'number',
								primary: true,
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'read').resolves([
					{
						field1: 'foo',
						field3: 'bar',
					},
				]);

				const res = await service.read(callCtx, [{field2: 12}]);

				expect(res).to.deep.equal([
					{
						field1: 'foo',
						field2: 'bar',
					},
				]);

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					select: {
						models: [
							{
								name: 'junk',
								fields: [
									{
										path: 'field1',
										type: 'string',
									},
									{
										path: 'field3',
										type: 'number',
									},
								],
							},
						],
					},
					where: {
						conditions: [
							{
								series: 'junk',
								path: 'field3',
								operator: 'in',
								value: [12],
							},
						],
					},
				});
			});

			it('should accept a single reference', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							store1: 'f1',
							store2: 'f2',
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								type: 'number',
								primary: true,
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'read').resolves([]);

				await service.read(callCtx, {
					field2: 12,
				});

				expect(myStub.getCall(0).args[1].where).to.deep.equal({
					conditions: [
						{
							series: 'junk',
							path: 'store2',
							operator: 'in',
							value: [12],
						},
					],
				});
			});

			it('should convert the reference for storage', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							key: 'key',
							name: 'name',
						},
						storage: {
							key: 'key',
							name: 'name',
						},
						info: {
							key: {
								type: 'json',
								storage: 'string',
								primary: true,
							},
							name: {
								type: 'string',
							},
						},
					}),
					{
						adapter,
					},
				);

				const myStub = stub(adapter, 'read').resolves([]);

				await service.read(callCtx, {
					key: {
						a: 1,
					},
				});

				expect(myStub.getCall(0).args[1].where).to.deep.equal({
					conditions: [
						{
							series: 'junk',
							path: 'key',
							operator: 'in',
							value: ['{"a":1}'],
						},
					],
				});
			});

			it('should not call the adapter without references', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							store1: 'f1',
							store2: 'f2',
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								type: 'number',
								primary: true,
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'read').resolves([]);

				const res = await service.read(callCtx, []);

				expect(res).to.deep.equal([]);
				expect(myStub.callCount).to.equal(0);
			});

			it('should match each composite key as a group', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						info: {
							f1: {
								type: 'string',
								primary: true,
							},
							f2: {
								type: 'number',
								primary: true,
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'read').resolves([]);

				await service.read(callCtx, [
					{
						field1: 'a',
						field2: 1,
					},
					{
						field1: 'b',
						field2: 2,
					},
				]);

				expect(myStub.getCall(0).args[1].where).to.deep.equal({
					join: 'or',
					conditions: [
						{
							join: 'and',
							conditions: [
								{
									series: 'junk',
									path: 'field1',
									operator: 'eq',
									value: 'a',
								},
								{
									series: 'junk',
									path: 'field2',
									operator: 'eq',
									value: 1,
								},
							],
						},
						{
							join: 'and',
							conditions: [
								{
									series: 'junk',
									path: 'field1',
									operator: 'eq',
									value: 'b',
								},
								{
									series: 'junk',
									path: 'field2',
									operator: 'eq',
									value: 2,
								},
							],
						},
					],
				});
			});
		});

		describe('externalRead', function () {
			it('should work without a validator', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							store1: 'f1',
							store2: 'f2',
						},
						external: {
							data: {
								prop1: 'f1',
								prop2: 'f2',
							},
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								primary: true,
								type: 'number',
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'read').resolves([
					{
						store1: 'foo',
						store2: 'bar',
					},
				]);

				const res = await service.externalRead(callCtx, [
					{data: {prop2: 12}},
				]);

				expect(res).to.deep.equal([
					{
						data: {
							prop1: 'foo',
							prop2: 'bar',
						},
					},
				]);

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					select: {
						models: [
							{
								name: 'junk',
								fields: [
									{
										path: 'store1',
										type: 'string',
									},
									{
										path: 'store2',
										type: 'number',
									},
								],
							},
						],
					},
					where: {
						conditions: [
							{
								series: 'junk',
								path: 'store2',
								operator: 'in',
								value: [12],
							},
						],
					},
				});
			});
		});

		describe('update', function () {
			it('should work without a validator', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							field1: 'f1',
							field3: 'f2',
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								primary: true,
								type: 'number',
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'update').resolves([
					{
						field1: 'foo',
						field3: 'bar',
					},
				]);

				const res = await service.update(callCtx, [
					{
						ref: {
							field2: 123,
						},
						delta: {
							field1: 'val-1',
							field2: 'val-2',
						},
					},
				]);

				expect(res).to.deep.equal([
					{
						field1: 'foo',
						field2: 'bar',
					},
				]);

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					model: {
						name: 'junk',
						fields: [
							{
								path: 'field1',
								type: 'string',
							},
							{
								path: 'field3',
								type: 'number',
							},
						],
					},
					params: [
						{
							field1: 'val-1',
							field3: 'val-2',
						},
					],
					where: {
						conditions: [
							{
								series: 'junk',
								path: 'field3',
								operator: 'eq',
								value: 123,
							},
						],
					},
				});
			});

			it('should work with a validator', async function () {
				const myValidator = new Validator();
				const myStub = stub(myValidator, 'validateSchema').resolves([
					{
						field: 'field1',
						error: 'fail-whale',
					},
				]);

				const model = new Model(serverCtx, {
					reference: 'junk',
					structure: {
						field1: 'f1',
						field2: 'f2',
					},
					storage: {
						field1: 'f1',
						field3: 'f2',
					},
					info: {
						f1: {
							primary: true,
							type: 'string',
						},
						f2: {
							type: 'number',
						},
					},
				});

				// updates are checked against what an update is allowed to be
				const updateSchema = new Schema({
					reference: 'junk-update',
					structure: [
						new SyntheticField({
							ref: 'f1',
							path: 'field1',
							extends: model.getField('f1'),
						}),
					],
				});

				const service = new Service(model, {
					adapter,
					controller,
					validator: myValidator,
					updateSchema,
				});

				let res: ContextualError = null;
				try {
					await service.update(callCtx, [
						{
							ref: {
								field1: 123,
							},
							delta: {
								field1: 'val-1',
								field2: 'val-2',
							},
						},
					]);
				} catch (ex) {
					res = <ContextualError>ex;
				}

				expect(res.message).to.equal('validation failed');
				expect(res.contexts[0].context).to.deep.equal({
					schema: 'junk-update',
					errors: [
						{
							field: 'field1',
							error: 'fail-whale',
						},
					],
				});

				expect(myStub.getCall(0).args[0]).to.equal(updateSchema);
				expect(myStub.getCall(0).args[1]).to.deep.equal({
					field1: 'val-1',
					field2: 'val-2',
				});
			});

			it('should convert the reference for storage', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							key: 'key',
							name: 'name',
						},
						storage: {
							key: 'key',
							name: 'name',
						},
						info: {
							key: {
								type: 'json',
								storage: 'string',
								primary: true,
							},
							name: {
								type: 'string',
							},
						},
					}),
					{
						adapter,
					},
				);

				const myStub = stub(adapter, 'update').resolves([]);

				await service.update(callCtx, [
					{
						ref: {
							key: {
								a: 1,
							},
						},
						delta: {
							name: 'x',
						},
					},
				]);

				expect(myStub.getCall(0).args[1].where).to.deep.equal({
					conditions: [
						{
							series: 'junk',
							path: 'key',
							operator: 'eq',
							value: '{"a":1}',
						},
					],
				});
			});

			it('should skip validation without an update schema', async function () {
				const myValidator = new Validator();
				const myStub = stub(myValidator, 'validateSchema').resolves([
					{
						field: 'field1',
						error: 'fail-whale',
					},
				]);

				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						info: {
							f1: {
								primary: true,
								type: 'string',
							},
							f2: {
								type: 'number',
							},
						},
					}),
					{
						adapter,
						controller,
						validator: myValidator,
					},
				);

				await service.update(callCtx, [
					{
						ref: {
							field1: 123,
						},
						delta: {
							field2: 2,
						},
					},
				]);

				expect(myStub.called).to.equal(false);
			});

			it('should work with actions', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							store1: 'f1',
							store2: 'f2',
						},
						info: {
							f1: {
								primary: true,
								type: 'string',
							},
							f2: {
								type: 'json',
								storage: 'string',
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'update').resolves([
					{
						store1: 'foo',
						store2: '{"a":"value"}',
					},
				]);

				const res = await service.update(callCtx, [
					{
						ref: {
							field1: 123,
						},
						delta: {
							field2: {
								foo: 'bar',
							},
						},
					},
				]);

				expect(res).to.deep.equal([
					{
						field1: 'foo',
						field2: {
							a: 'value',
						},
					},
				]);

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					model: {
						name: 'junk',
						fields: [
							{
								path: 'store1',
								type: 'string',
							},
							{
								path: 'store2',
								type: 'string',
							},
						],
					},
					params: [
						{
							store2: '{"foo":"bar"}',
						},
					],
					where: {
						conditions: [
							{
								series: 'junk',
								path: 'store1',
								operator: 'eq',
								value: 123,
							},
						],
					},
				});
			});
		});

		describe('externalUpdate', function () {
			it('should work without a validator', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							store1: 'f1',
							store2: 'f2',
						},
						external: {
							data: {
								prop1: 'f1',
								prop2: 'f2',
							},
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								primary: true,
								type: 'number',
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'update').resolves([
					{
						store1: 'foo',
						store2: 'bar',
					},
				]);

				const res = await service.externalUpdate(callCtx, [
					{
						ref: {
							data: {
								prop2: 123,
							},
						},
						delta: {
							data: {
								prop1: 'val-1',
								prop2: 'val-2',
							},
						},
					},
				]);

				expect(res).to.deep.equal([
					{
						data: {
							prop1: 'foo',
							prop2: 'bar',
						},
					},
				]);

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					model: {
						name: 'junk',
						fields: [
							{
								path: 'store1',
								type: 'string',
							},
							{
								path: 'store2',
								type: 'number',
							},
						],
					},
					params: [
						{
							store1: 'val-1',
							store2: 'val-2',
						},
					],
					where: {
						conditions: [
							{
								series: 'junk',
								path: 'store2',
								operator: 'eq',
								value: 123,
							},
						],
					},
				});
			});
		});

		describe('delete', function () {
			it('should work without a validator', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							field1: 'f1',
							field3: 'f2',
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								primary: true,
								type: 'number',
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'delete').resolves(null);

				stub(service, 'read').resolves([
					{
						field1: 'foo',
						field2: 'bar',
					},
				]);

				const res = await service.delete(callCtx, [
					{
						field2: 123,
					},
				]);

				expect(res).to.deep.equal([
					{
						field1: 'foo',
						field2: 'bar',
					},
				]);

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					model: {
						name: 'junk',
						fields: [
							{
								path: 'field1',
								type: 'string',
							},
							{
								path: 'field3',
								type: 'number',
							},
						],
					},
					where: {
						conditions: [
							{
								series: 'junk',
								path: 'field3',
								operator: 'in',
								value: [123],
							},
						],
					},
				});
			});

			it('should convert the reference for storage', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							key: 'key',
							name: 'name',
						},
						storage: {
							key: 'key',
							name: 'name',
						},
						info: {
							key: {
								type: 'json',
								storage: 'string',
								primary: true,
							},
							name: {
								type: 'string',
							},
						},
					}),
					{
						adapter,
					},
				);

				const myStub = stub(adapter, 'delete').resolves(1);

				await service.delete(callCtx, [
					{
						key: {
							a: 1,
						},
					},
				]);

				expect(myStub.getCall(0).args[1].where).to.deep.equal({
					conditions: [
						{
							series: 'junk',
							path: 'key',
							operator: 'in',
							value: ['{"a":1}'],
						},
					],
				});
			});

			it('should only delete what the controller allows', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							store1: 'f1',
							store2: 'f2',
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								type: 'number',
								primary: true,
							},
						},
					}),
					{
						adapter,
						controller: Object.assign({}, controller, {
							async canDelete(ctx, datums) {
								return datums.slice(1);
							},
						}),
					},
				);

				const myStub = stub(adapter, 'delete').resolves(1);
				stub(service, 'read').resolves([]);

				await service.delete(callCtx, [
					{
						field2: 1,
					},
					{
						field2: 2,
					},
				]);

				expect(myStub.getCall(0).args[1].where).to.deep.equal({
					conditions: [
						{
							series: 'junk',
							path: 'store2',
							operator: 'in',
							value: [2],
						},
					],
				});
			});
		});

		describe('externalDelete', function () {
			it('should work without a validator', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							store1: 'f1',
							store2: 'f2',
						},
						external: {
							data: {
								prop1: 'f1',
								prop2: 'f2',
							},
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								primary: true,
								type: 'number',
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'delete').resolves(null);

				stub(service, 'read').resolves([
					{
						field1: 'foo',
						field2: 'bar',
					},
				]);

				const res = await service.externalDelete(callCtx, [
					{
						data: {
							prop2: 123,
						},
					},
				]);

				expect(res).to.deep.equal([
					{
						data: {
							prop1: 'foo',
							prop2: 'bar',
						},
					},
				]);

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					model: {
						name: 'junk',
						fields: [
							{
								path: 'store1',
								type: 'string',
							},
							{
								path: 'store2',
								type: 'number',
							},
						],
					},
					where: {
						conditions: [
							{
								series: 'junk',
								path: 'store2',
								operator: 'in',
								value: [123],
							},
						],
					},
				});
			});
		});

		describe('select', function () {
			it('should work without actions', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							field1: 'f1',
							field3: 'f2',
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								type: 'number',
								primary: true,
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'read').resolves([
					{
						field1: 'foo',
						field3: 'bar',
					},
				]);

				const res = await service.select(callCtx, {
					params: {
						field2: 12,
					},
					actions: {
						sort: 'field',
						filter: 'do_it',
						junk: 'some_value',
					},
				});

				expect(res).to.deep.equal([
					{
						field1: 'foo',
						field2: 'bar',
					},
				]);

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					select: {
						models: [
							{
								name: 'junk',
								fields: [
									{
										path: 'field1',
										type: 'string',
									},
									{
										path: 'field3',
										type: 'number',
									},
								],
							},
						],
					},
					where: {
						conditions: [
							{
								series: 'junk',
								path: 'field3',
								operator: 'eq',
								value: 12,
							},
						],
					},
				});

				expect(myStub.getCall(0).args[2]).to.deep.equal({});
			});

			it('should work with actions', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							field1: 'f1',
							field3: 'f2',
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								type: 'number',
								primary: true,
							},
						},
					}),
					{
						adapter,
						controller,
						actions: {
							sort: {
								type: 'string',
							},
							filter: {
								type: 'string',
								fn: (input) => {
									return input.concat(input);
								},
							},
						},
					},
				);

				const myStub = stub(adapter, 'read').resolves([
					{
						field1: 'foo',
						field3: 'bar',
					},
				]);

				const res = await service.select(callCtx, {
					params: {
						field2: 12,
					},
					actions: {
						sort: 'field',
						filter: 'do_it',
						junk: 'some_value',
					},
				});

				expect(res).to.deep.equal([
					{
						field1: 'foo',
						field2: 'bar',
					},
					{
						field1: 'foo',
						field2: 'bar',
					},
				]);

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					select: {
						models: [
							{
								name: 'junk',
								fields: [
									{
										path: 'field1',
										type: 'string',
									},
									{
										path: 'field3',
										type: 'number',
									},
								],
							},
						],
					},
					where: {
						conditions: [
							{
								series: 'junk',
								path: 'field3',
								operator: 'eq',
								value: 12,
							},
						],
					},
				});

				// TODO: probably want to
				expect(myStub.getCall(0).args[2]).to.deep.equal({
					sort: 'field',
				});
			});

			it('should filter on one value of a list', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: [
							{
								path: 'id',
								ref: 'id',
							},
							{
								path: 'tags[].name',
								ref: 'tag',
							},
						],
						external: [
							{
								path: 'id',
								ref: 'id',
							},
							{
								path: 'labels[].text',
								ref: 'tag',
							},
						],
						storage: [
							{
								path: 'id',
								ref: 'id',
							},
							{
								path: 'names[].value',
								ref: 'tag',
							},
						],
						info: {
							id: {
								type: 'string',
								primary: true,
							},
							tag: {
								type: 'string',
							},
						},
					}),
					{
						adapter,
					},
				);

				const myStub = stub(adapter, 'read').resolves([]);

				await service.externalSelect(callCtx, {
					where: {
						conditions: [
							{
								path: 'labels[].text',
								operator: 'eq',
								value: 'blue',
							},
							{
								path: 'labels[].text',
								operator: 'in',
								value: ['blue', null],
							},
						],
					},
				});

				expect(myStub.getCall(0).args[1].where).to.deep.equal({
					conditions: [
						{
							series: 'junk',
							path: 'names[].value',
							operator: 'eq',
							value: 'blue',
						},
						{
							series: 'junk',
							path: 'names[].value',
							operator: 'in',
							value: ['blue', null],
						},
					],
				});
			});

			it('should tell the adapter how fields are stored', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							id: 'id',
							tags: 'tags',
							scores: 'scores',
						},
						storage: {
							id: 'id',
							tags: 'tags',
							scores: 'scores',
						},
						info: {
							id: {
								type: 'string',
								primary: true,
							},
							tags: {
								type: 'string',
								isMany: true,
							},
							scores: {
								type: 'json',
								storage: 'string',
								isMany: true,
							},
						},
					}),
					{
						adapter,
					},
				);

				const myStub = stub(adapter, 'read').resolves([]);

				await service.select(callCtx, {});

				expect(myStub.getCall(0).args[1].select.models).to.deep.equal([
					{
						name: 'junk',
						fields: [
							{
								path: 'id',
								type: 'string',
							},
							{
								path: 'tags',
								type: 'string',
								isMany: true,
							},
							{
								path: 'scores',
								type: 'string',
							},
						],
					},
				]);
			});

			it('should build where, sort, and offset from model paths', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							store1: 'f1',
							store2: 'f2',
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								type: 'number',
								primary: true,
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'read').resolves([]);

				await service.select(callCtx, {
					where: {
						join: 'or',
						conditions: [
							{
								path: 'field1',
								operator: 'eq',
								value: 'a',
							},
							{
								join: 'and',
								conditions: [
									{
										path: 'field2',
										operator: 'gte',
										value: 1,
									},
									{
										path: 'field2',
										operator: 'in',
										value: [3, 4],
									},
								],
							},
						],
					},
					sort: [
						{
							path: 'field2',
							ascending: false,
						},
					],
					offset: {
						start: '10',
						limit: 5,
					},
				});

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					select: {
						models: [
							{
								name: 'junk',
								fields: [
									{
										path: 'store1',
										type: 'string',
									},
									{
										path: 'store2',
										type: 'number',
									},
								],
							},
						],
						sorts: [
							{
								series: 'junk',
								path: 'store2',
								ascending: false,
							},
						],
						offset: {
							start: '10',
							limit: 5,
						},
					},
					where: {
						join: 'or',
						conditions: [
							{
								series: 'junk',
								path: 'store1',
								operator: 'eq',
								value: 'a',
							},
							{
								join: 'and',
								conditions: [
									{
										series: 'junk',
										path: 'store2',
										operator: 'gte',
										value: 1,
									},
									{
										series: 'junk',
										path: 'store2',
										operator: 'in',
										value: [3, 4],
									},
								],
							},
						],
					},
				});
			});

			it('should leave out where with nothing to filter on', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							store1: 'f1',
							store2: 'f2',
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								type: 'number',
								primary: true,
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'read').resolves([]);

				await service.select(callCtx, {});

				expect('where' in myStub.getCall(0).args[1]).to.equal(false);
			});

			it('should throw on a path the model does not have', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							store1: 'f1',
							store2: 'f2',
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								type: 'number',
								primary: true,
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				stub(adapter, 'read').resolves([]);

				let failed = false;
				try {
					await service.select(callCtx, {
						where: {
							conditions: [
								{
									path: 'nope',
									operator: 'eq',
									value: 1,
								},
							],
						},
					});
					// eslint-disable-next-line
				} catch (ex) {
					failed = true;
				}

				expect(failed).to.equal(true);
			});
		});

		describe('externalSelect', function () {
			it('should work without actions', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							store1: 'f1',
							store2: 'f2',
						},
						external: {
							data: {
								prop1: 'f1',
								prop2: 'f2',
							},
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								primary: true,
								type: 'number',
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'read').resolves([
					{
						store1: 'foo',
						store2: 'bar',
					},
				]);

				const res = await service.externalSelect(callCtx, {
					params: {
						data: {prop2: 12},
					},
					actions: {
						sort: 'field',
						filter: 'do_it',
						junk: 'some_value',
					},
				});

				expect(res).to.deep.equal([
					{
						data: {
							prop1: 'foo',
							prop2: 'bar',
						},
					},
				]);

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					select: {
						models: [
							{
								name: 'junk',
								fields: [
									{
										path: 'store1',
										type: 'string',
									},
									{
										path: 'store2',
										type: 'number',
									},
								],
							},
						],
					},
					where: {
						conditions: [
							{
								series: 'junk',
								path: 'store2',
								operator: 'eq',
								value: 12,
							},
						],
					},
				});

				expect(myStub.getCall(0).args[2]).to.deep.equal({});
			});

			it('should work with actions', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							store1: 'f1',
							store2: 'f2',
						},
						external: {
							data: {
								prop1: 'f1',
								prop2: 'f2',
							},
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								primary: true,
								type: 'number',
							},
						},
					}),
					{
						adapter,
						controller,
						actions: {
							sort: {
								type: 'string',
							},
							filter: {
								type: 'string',
								fn: (input) => {
									return input.concat(input);
								},
							},
						},
					},
				);

				const myStub = stub(adapter, 'read').resolves([
					{
						store1: 'foo',
						store2: 'bar',
					},
				]);

				const res = await service.externalSelect(callCtx, {
					params: {
						data: {prop2: 12},
					},
					actions: {
						sort: 'field',
						filter: 'do_it',
						junk: 'some_value',
					},
				});

				expect(res).to.deep.equal([
					{
						data: {
							prop1: 'foo',
							prop2: 'bar',
						},
					},
					{
						data: {
							prop1: 'foo',
							prop2: 'bar',
						},
					},
				]);

				expect(myStub.getCall(0).args[1]).to.deep.equal({
					select: {
						models: [
							{
								name: 'junk',
								fields: [
									{
										path: 'store1',
										type: 'string',
									},
									{
										path: 'store2',
										type: 'number',
									},
								],
							},
						],
					},
					where: {
						conditions: [
							{
								series: 'junk',
								path: 'store2',
								operator: 'eq',
								value: 12,
							},
						],
					},
				});

				expect(myStub.getCall(0).args[2]).to.deep.equal({
					sort: 'field',
				});
			});

			it('should not find a field that is not external', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						external: {
							ext1: 'f1',
						},
						info: {
							f1: {
								primary: true,
								type: 'string',
							},
							f2: {
								type: 'string',
							},
						},
					}),
					{
						adapter,
					},
				);

				let res = null;
				try {
					await service.externalSelect(callCtx, {
						where: {
							conditions: [
								{
									path: 'field2',
									operator: 'eq',
									value: 'a',
								},
							],
						},
					});
				} catch (ex) {
					res = ex;
				}

				expect(res.contexts[0].code).to.equal('BM_MODELING_SELECT_PATH');
			});

			it('should turn external paths into storage paths', async function () {
				const service = new Service(
					new Model(serverCtx, {
						reference: 'junk',
						structure: {
							field1: 'f1',
							field2: 'f2',
						},
						storage: {
							store1: 'f1',
							store2: 'f2',
						},
						external: {
							data: {
								prop1: 'f1',
								prop2: 'f2',
							},
						},
						info: {
							f1: {
								type: 'string',
							},
							f2: {
								primary: true,
								type: 'number',
							},
						},
					}),
					{
						adapter,
						controller,
					},
				);

				const myStub = stub(adapter, 'read').resolves([]);

				await service.externalSelect(callCtx, {
					where: {
						conditions: [
							{
								path: 'data.prop2',
								operator: 'lt',
								value: 5,
							},
						],
					},
					sort: [
						{
							path: 'data.prop1',
							ascending: true,
						},
					],
				});

				const res = myStub.getCall(0).args[1];

				expect(res.select.sorts).to.deep.equal([
					{
						series: 'junk',
						path: 'store1',
						ascending: true,
					},
				]);
				expect(res.where).to.deep.equal({
					conditions: [
						{
							series: 'junk',
							path: 'store2',
							operator: 'lt',
							value: 5,
						},
					],
				});
			});
		});
	});
});
