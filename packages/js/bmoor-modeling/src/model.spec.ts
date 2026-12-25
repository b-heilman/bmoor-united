import {expect} from 'chai';

import type {ContextualError} from '@bmoor/error';

import {Converter, converter} from './converter.ts';
import {Hooker, hooks} from './hooker.ts';
import {Model} from './model.ts';
import {ModelContext} from './model/context.ts';
import {types} from './typing.ts';

describe('@bmoor-modeling::Model', function () {
	let ctx;

	beforeEach(function () {
		ctx = new ModelContext(hooks, converter);
	});

	describe('definition', function () {
		it('should fail when nothing converts to the storage type', function () {
			let res = null;
			try {
				new Model(ctx, {
					reference: 'junk',
					structure: {
						foo: 'f-1',
					},
					storage: {
						bar: 'f-1',
					},
					info: {
						'f-1': {
							type: 'string',
							storage: 'number',
						},
					},
				});
			} catch (ex) {
				res = ex;
			}

			expect(res.contexts[0].code).to.equal('BM_MODELING_NO_CONVERTER');
		});

		it('should fail when nothing converts to the external type', function () {
			let res = null;
			try {
				new Model(ctx, {
					reference: 'junk',
					structure: {
						foo: 'f-1',
					},
					external: {
						bar: 'f-1',
					},
					info: {
						'f-1': {
							type: 'string',
							external: 'number',
						},
					},
				});
			} catch (ex) {
				res = ex;
			}

			expect(res.contexts[0].code).to.equal('BM_MODELING_NO_CONVERTER');
		});

		it('should fail when a converted field is not in the structure', function () {
			let res = null;
			try {
				new Model(ctx, {
					reference: 'junk',
					structure: {
						foo: 'f-1',
					},
					info: {
						'f-1': {
							type: 'json',
							storage: 'string',
						},
					},
				});
			} catch (ex) {
				res = ex;
			}

			expect(res.contexts[0].code).to.equal('BM_MODELING_UNMAPPED_TYPE');
		});

		it('should fail when a structure uses an unknown field', function () {
			let res = null;
			try {
				new Model(ctx, {
					reference: 'junk',
					structure: {
						foo: 'f-1',
					},
					storage: {
						bar: 'f-2',
					},
					info: {
						'f-1': {
							type: 'string',
						},
					},
				});
			} catch (ex) {
				res = ex;
			}

			expect(res.contexts[0].code).to.equal('BM_MODELING_UNKNOWN_FIELD');
		});

		it('should fail when a field has no info', function () {
			let res = null;
			try {
				new Model(ctx, {
					reference: 'junk',
					structure: {
						foo: 'f-1',
					},
					info: {},
				});
			} catch (ex) {
				res = ex;
			}

			expect(res.contexts[0].code).to.equal('BM_MODELING_NO_INFO');
		});

		it('should fail when a list is not a list in the other structure', function () {
			const res = [];
			const paths = [
				['tags[].name', 'tag_names'],
				['tags', 'tag_names[]'],
				['a[].b[].c', 'a[].c'],
			];

			for (const [path, other] of paths) {
				for (const target of ['storage', 'external']) {
					try {
						new Model(ctx, {
							reference: 'junk',
							structure: [
								{
									path: 'id',
									ref: 'id',
								},
								{
									path,
									ref: 'tag',
								},
							],
							[target]: [
								{
									path: 'id',
									ref: 'id',
								},
								{
									path: other,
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
						});
					} catch (ex) {
						res.push((<ContextualError>ex).contexts[0].code);
					}
				}
			}

			expect(res).to.deep.equal(
				new Array(6).fill('BM_MODELING_LIST_MISMATCH'),
			);
		});

		it('should keep the properties of a list item together', function () {
			const model = new Model(ctx, {
				reference: 'junk',
				structure: [
					{
						path: 'tags[].id',
						ref: 'id',
					},
					{
						path: 'tags[].name',
						ref: 'name',
					},
				],
				storage: [
					{
						path: 'tag_ids[]',
						ref: 'id',
					},
					{
						path: 'tag_names[]',
						ref: 'name',
					},
				],
				info: {
					id: {
						type: 'number',
						primary: true,
					},
					name: {
						type: 'string',
					},
				},
			});
			const datum = {
				tags: [
					{
						id: 1,
						name: 'red',
					},
					{
						id: 2,
						name: 'blue',
					},
				],
			};

			const res = model.deflate(datum);

			expect(res).to.deep.equal({
				tag_ids: [1, 2],
				tag_names: ['red', 'blue'],
			});
			expect(model.fromDeflated(res)).to.deep.equal(datum);
		});

		it('should fail without a primary field', function () {
			let res = null;
			try {
				new Model(ctx, {
					reference: 'junk',
					structure: {
						foo: 'f-1',
					},
					info: {
						'f-1': {
							type: 'string',
						},
					},
				});
			} catch (ex) {
				res = ex;
			}

			expect(res.contexts[0].code).to.equal('BM_MODELING_NO_PRIMARY');
		});
	});

	describe('::inflate', function () {
		it('should correctly transform', function () {
			const model = new Model(ctx, {
				reference: 'junk',
				structure: {
					foo: {
						bar: 'f-1',
						bar2: 'f-2',
					},
				},
				external: {
					hello: {
						world: 'f-1',
					},
					einsZwei: 'f-2',
				},
				info: {
					'f-1': {
						primary: true,
						type: 'string',
					},
					'f-2': {
						type: 'number',
					},
				},
			});

			expect(
				model.inflate({
					foo: {bar: 1, bar2: 2},
				}),
			).to.deep.equal({
				hello: {
					world: 1,
				},
				einsZwei: 2,
			});

			expect(
				model.fromInflated({
					hello: {
						world: 1,
					},
					einsZwei: 2,
				}),
			).to.deep.equal({
				foo: {bar: 1, bar2: 2},
			});
		});

		it('should properly convert', function () {
			const model = new Model(ctx, {
				reference: 'junk',
				structure: {
					helloWorld: 'f-1',
					foo: {
						bar: 'f-2',
					},
				},
				external: {
					hello: {
						world: 'f-1',
					},
					einsZwei: 'f-2',
				},
				info: {
					'f-1': {
						primary: true,
						type: 'string',
						external: 'json',
					},
					'f-2': {
						type: 'number',
					},
				},
			});

			expect(
				model.inflate({
					helloWorld: '{"eins":1,"zwei":2}',
					foo: {
						bar: 2,
					},
				}),
			).to.deep.equal({
				hello: {
					world: {
						eins: 1,
						zwei: 2,
					},
				},
				einsZwei: 2,
			});

			expect(
				model.fromInflated({
					hello: {
						world: {
							eins: 1,
							zwei: 2,
						},
					},
					einsZwei: 2,
				}),
			).to.deep.equal({
				helloWorld: '{"eins":1,"zwei":2}',
				foo: {
					bar: 2,
				},
			});
		});
	});

	describe('types with an external', function () {
		const typing = types.clone();
		const colors = new Converter({
			color: {
				string: (v: number) => '#' + v.toString(16).padStart(6, '0'),
			},
			string: {
				color: (v: string) => parseInt(v.substring(1), 16),
			},
		});
		const info = {
			id: {
				type: 'string',
				primary: true,
			},
			main: {
				type: 'color',
			},
			others: {
				type: 'color',
				isMany: true,
			},
			layer: {
				type: 'color',
			},
		};
		const structure = {
			id: 'id',
			main: 'main',
			others: 'others',
			layers: ['layer'],
		};

		before(function () {
			typing.addType('color', {
				alias: {
					json: 'number',
					typescript: 'number',
					python: 'int',
					graphql: 'Int',
					external: 'string',
				},
				validations: ['number', 'int'],
			});
		});

		it('should convert one value at a time', function () {
			const model = new Model(new ModelContext(hooks, colors, typing), {
				reference: 'junk',
				info,
				structure,
			});
			const datum = {
				id: 'a',
				main: 255,
				others: [1, null],
				layers: [2, 3],
			};
			const res = model.inflate(datum);

			expect(res).to.deep.equal({
				id: 'a',
				main: '#0000ff',
				others: ['#000001', null],
				layers: ['#000002', '#000003'],
			});
			expect(model.fromInflated(res)).to.deep.equal(datum);
			expect(model.getField('main').getExternalType()).to.equal('string');
		});

		it('should convert with an external structure', function () {
			const model = new Model(new ModelContext(hooks, colors, typing), {
				reference: 'junk',
				info,
				structure,
				external: {
					id: 'id',
					colors: {
						more: 'others',
						list: ['layer'],
					},
				},
			});
			const res = model.inflate({
				id: 'a',
				main: 255,
				others: [1, null],
				layers: [2, 3],
			});

			expect(res).to.deep.equal({
				id: 'a',
				colors: {
					more: ['#000001', null],
					list: ['#000002', '#000003'],
				},
			});
			expect(
				model.readExternal(model.getField('main'), '#0000ff'),
			).to.equal(255);
		});

		it('should fail when nothing converts it', function () {
			let res = null;
			try {
				new Model(new ModelContext(hooks, converter, typing), {
					reference: 'junk',
					info,
					structure,
				});
			} catch (ex) {
				res = (<ContextualError>ex).contexts[0].code;
			}

			expect(res).to.equal('BM_MODELING_NO_CONVERTER');
		});
	});

	describe('::deflate', function () {
		it('should correctly transform', function () {
			const model = new Model(ctx, {
				reference: 'junk',
				structure: {
					foo: {
						bar: 'f-1',
						bar2: 'f-2',
					},
				},
				storage: {
					hello: {
						world: 'f-1',
					},
					einsZwei: 'f-2',
				},
				info: {
					'f-1': {
						primary: true,
						type: 'string',
					},
					'f-2': {
						type: 'number',
					},
				},
			});

			expect(
				model.deflate({
					foo: {bar: 1, bar2: 2},
				}),
			).to.deep.equal({
				hello: {
					world: 1,
				},
				einsZwei: 2,
			});

			expect(
				model.fromDeflated({
					hello: {
						world: 1,
					},
					einsZwei: 2,
				}),
			).to.deep.equal({
				foo: {bar: 1, bar2: 2},
			});
		});

		it('should correctly convert', function () {
			const model = new Model(ctx, {
				reference: 'junk',
				structure: {
					helloWorld: 'f-1',
					foo: {
						bar: 'f-2',
					},
				},
				storage: {
					hello: {
						world: 'f-1',
					},
					einsZwei: 'f-2',
				},
				info: {
					'f-1': {
						primary: true,
						type: 'string',
						storage: 'json',
					},
					'f-2': {
						type: 'number',
					},
				},
			});

			expect(
				model.deflate({
					helloWorld: '{"eins":1,"zwei":2}',
					foo: {
						bar: 2,
					},
				}),
			).to.deep.equal({
				hello: {
					world: {
						eins: 1,
						zwei: 2,
					},
				},
				einsZwei: 2,
			});

			expect(
				model.fromDeflated({
					hello: {
						world: {
							eins: 1,
							zwei: 2,
						},
					},
					einsZwei: 2,
				}),
			).to.deep.equal({
				helloWorld: '{"eins":1,"zwei":2}',
				foo: {
					bar: 2,
				},
			});
		});
	});

	describe('hooks', function () {
		describe('with function', function () {
			it('should work', function () {
				const model = new Model(ctx, {
					reference: 'junk',
					structure: {
						foo: {
							bar: 'f-1',
							bar2: 'f-2',
						},
					},
					info: {
						'f-1': {
							primary: true,
							type: 'string',
						},
						'f-2': {
							type: 'number',
						},
					},
					hooks: {
						'f-1': {
							onCreate: function (value) {
								expect(value).to.equal('eins');
								return 'create-1';
							},
							onRead: function (value) {
								expect(value).to.equal('create-1');
								return 'read-1';
							},
							onUpdate: function (value) {
								expect(value).to.equal('read-1');
								return 'update-1';
							},
							onInflate: function (value) {
								expect(value).to.equal('update-1');
								return 'inflate-1';
							},
							onDeflate: function (value) {
								expect(value).to.equal('inflate-1');
								return 'deflate-1';
							},
						},
						'f-2': {
							onRead: function (value) {
								expect(value).to.equal(1);
								return 102;
							},
						},
					},
				});

				const datum = {
					foo: {
						bar: 'eins',
						bar2: 1,
					},
				};

				expect(model.onCreate(datum)).to.deep.equal({
					foo: {
						bar: 'create-1',
						bar2: 1,
					},
				});

				expect(model.onRead(datum)).to.deep.equal({
					foo: {
						bar: 'read-1',
						bar2: 102,
					},
				});

				expect(model.onUpdate(datum)).to.deep.equal({
					foo: {
						bar: 'update-1',
						bar2: 102,
					},
				});

				expect(model.onInflate(datum)).to.deep.equal({
					foo: {
						bar: 'inflate-1',
						bar2: 102,
					},
				});

				expect(model.onDeflate(datum)).to.deep.equal({
					foo: {
						bar: 'deflate-1',
						bar2: 102,
					},
				});
			});
		});

		describe('with hook registry', function () {
			it('should work', function () {
				const model = new Model(ctx, {
					reference: 'junk',
					structure: {
						foo: {
							bar: 'f-1',
							bar2: 'f-2',
						},
					},
					info: {
						'f-1': {
							primary: true,
							type: 'string',
						},
						'f-2': {
							type: 'number',
						},
					},
					hooks: {
						'f-1': 'eins',
						'f-2': 'zwei',
					},
				});

				ctx.setHooker(
					new Hooker({
						eins: {
							onCreate: function (value) {
								expect(value).to.equal('eins');
								return 'create-1';
							},
							onRead: function (value) {
								expect(value).to.equal('create-1');
								return 'read-1';
							},
							onUpdate: function (value) {
								expect(value).to.equal('read-1');
								return 'update-1';
							},
							onInflate: function (value) {
								expect(value).to.equal('update-1');
								return 'inflate-1';
							},
							onDeflate: function (value) {
								expect(value).to.equal('inflate-1');
								return 'deflate-1';
							},
						},
						zwei: {
							onRead: function (value) {
								expect(value).to.equal(1);
								return 102;
							},
						},
					}),
				);

				const datum = {
					foo: {
						bar: 'eins',
						bar2: 1,
					},
				};

				expect(model.onCreate(datum)).to.deep.equal({
					foo: {
						bar: 'create-1',
						bar2: 1,
					},
				});

				expect(model.onRead(datum)).to.deep.equal({
					foo: {
						bar: 'read-1',
						bar2: 102,
					},
				});

				expect(model.onUpdate(datum)).to.deep.equal({
					foo: {
						bar: 'update-1',
						bar2: 102,
					},
				});

				expect(model.onInflate(datum)).to.deep.equal({
					foo: {
						bar: 'inflate-1',
						bar2: 102,
					},
				});

				expect(model.onDeflate(datum)).to.deep.equal({
					foo: {
						bar: 'deflate-1',
						bar2: 102,
					},
				});
			});
		});
	});
});
