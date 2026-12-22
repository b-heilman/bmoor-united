import {expect} from 'chai';

import {Dictionary} from './dictionary.ts';
import {FieldNeed} from './field.interface.ts';
import {Schema} from './schema.ts';
import {SyntheticComputedField} from './synthetic/computed.ts';
import {SyntheticField} from './synthetic/field.ts';
import type {TypingAlias} from './typing.interface.ts';
import {types} from './typing.ts';

describe('@bmoor/schema :: Knowledge', function () {
	let knowledge: Dictionary<TypingAlias>;

	beforeEach(function () {
		knowledge = new Dictionary<TypingAlias>(types);

		knowledge.addSchema(
			new Schema({
				reference: 's-1',
				info: {
					foo: {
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
		);

		knowledge.addSchema(
			new Schema({
				reference: 's-2',
				info: {
					hello: {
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
		);

		knowledge.addSchema(
			new Schema({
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
						fields: ['otherId'],
						other: 's-2',
						otherFields: ['hello'],
					},
					{
						reference: 'mount',
						type: 'toMany',
						fields: ['id'],
						other: 's-1',
						otherFields: ['foo'],
					},
				],
			}),
		);
	});

	it('should allow reading', async function () {
		const ref2 = knowledge.getSchema('s-2').getReference();

		expect(ref2).to.deep.equal('s-2');
	});
	describe('::addSchema', function () {
		it('should fail when a field has an unknown type', function () {
			let failed = false;
			try {
				knowledge.addSchema(
					new Schema({
						reference: 's-4',
						info: {
							foo: {
								type: 'strng',
							},
						},
						structure: {
							foo: 'foo',
						},
					}),
				);
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
			expect(knowledge.getSchema('s-4')).to.equal(undefined);
		});

		it('should allow a type once it is added', function () {
			const myTypes = types.clone();
			const dict = new Dictionary(myTypes);

			myTypes.addType('date', {
				alias: {
					json: 'string',
					typescript: 'Date',
					python: 'datetime',
				},
				info: {
					validations: [],
				},
			});
			dict.addSchema(
				new Schema({
					reference: 's-4',
					info: {
						foo: {
							type: 'date',
						},
					},
					structure: {
						foo: 'foo',
					},
				}),
			);

			expect(dict.getSchema('s-4').getReference()).to.equal('s-4');
		});
	});

	describe('::getRelationship', function () {
		it('should resolve schemas and fields', function () {
			const res = knowledge.getRelationship('s-3', 'parent');

			expect(res.type).to.equal('toOne');
			expect(res.mount).to.equal(null);
			expect(res.other).to.equal(knowledge.getSchema('s-2'));
			expect(res.fields).to.deep.equal([
				knowledge.getSchema('s-3').getField('otherId'),
			]);
			expect(res.otherFields).to.deep.equal([
				knowledge.getSchema('s-2').getField('hello'),
			]);
		});

		it('should return null for unknown relationships', function () {
			expect(knowledge.getRelationship('s-3', 'nope')).to.equal(null);
			expect(knowledge.getRelationship('nope', 'parent')).to.equal(null);
		});

		it('should fail when the other schema is missing', function () {
			knowledge.addSchema(
				new Schema({
					reference: 's-4',
					info: {
						id: {
							type: 'string',
						},
					},
					structure: [
						{
							path: 'id',
							ref: 'id',
						},
					],
					relationships: [
						{
							reference: 'ghost',
							type: 'toOne',
							fields: ['id'],
							other: 'missing',
							otherFields: ['id'],
						},
					],
				}),
			);

			let failed = false;
			try {
				knowledge.getRelationship('s-4', 'ghost');
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});
	});

	describe('::getTruth', function () {
		let user: Schema;

		function buildOrder(truth) {
			return new Schema({
				reference: 'order',
				info: {
					id: {
						type: 'string',
						primary: true,
					},
					email: {
						type: 'string',
						truth,
					},
				},
				structure: [
					{
						path: 'id',
						ref: 'id',
					},
					{
						path: 'customer.email',
						ref: 'email',
					},
				],
			});
		}

		beforeEach(function () {
			user = new Schema({
				reference: 'user',
				info: {
					email: {
						type: 'string',
					},
				},
				structure: [
					{
						path: 'email',
						ref: 'email',
					},
				],
			});

			knowledge.addSchema(user);
		});

		it('should find the field that is the source of truth', function () {
			const order = buildOrder({
				schema: 'user',
				field: 'email',
			});

			knowledge.addSchema(order);

			const res = knowledge.getTruth(order.getField('email'));

			expect(res).to.equal(user.getField('email'));
		});

		it('should return null for a field without a truth', function () {
			const order = buildOrder(undefined);

			knowledge.addSchema(order);

			const res = knowledge.getTruth(order.getField('id'));

			expect(res).to.equal(null);
		});

		it('should throw when the truth schema is unknown', function () {
			let failed = false;
			try {
				knowledge.addSchema(
					buildOrder({
						schema: 'nope',
						field: 'email',
					}),
				);
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
			expect(knowledge.getSchema('order')).to.equal(undefined);
		});

		it('should throw when the truth field is unknown', function () {
			let failed = false;
			try {
				knowledge.addSchema(
					buildOrder({
						schema: 'user',
						field: 'nope',
					}),
				);
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});
	});

	describe('::load', function () {
		let source: Dictionary<TypingAlias>;

		beforeEach(function () {
			const user = new Schema({
				reference: 'user',
				info: {
					id: {
						type: 'string',
						primary: true,
					},
					first: {
						type: 'string',
						need: FieldNeed.required,
					},
					last: {
						type: 'string',
					},
				},
				structure: [
					{
						path: 'id',
						ref: 'id',
					},
					{
						path: 'first',
						ref: 'first',
					},
					{
						path: 'last',
						ref: 'last',
					},
				],
			});

			const first = new SyntheticField({
				ref: 'first',
				path: 'name.first',
				extends: user.getField('first'),
			});
			const last = new SyntheticField({
				ref: 'last',
				path: 'name.last',
				extends: user.getField('last'),
			});

			source = new Dictionary<TypingAlias>(types);
			source.addMethod('join', (a, sep, b) => a + sep + b);
			source.addSchema(user);
			source.addSchema(
				new Schema({
					reference: 'user-view',
					structure: [
						new SyntheticField({
							ref: 'userId',
							path: 'id',
							extends: user.getField('id'),
						}),
						first,
						last,
						new SyntheticComputedField({
							ref: 'sort',
							path: 'sort',
							info: {
								type: 'string',
							},
							arguments: [last, ', ', first],
							method: 'join',
						}),
					],
				}),
			);
		});

		it('should load what toJSON wrote out', function () {
			const json = source.toJSON();
			const res = new Dictionary<TypingAlias>(types);

			res.addMethod('join', (a, sep, b) => a + sep + b);
			res.load(json);

			expect(res.toJSON()).to.deep.equal(json);
		});

		it('should point synthetic fields back at the loaded schemas', function () {
			const res = new Dictionary<TypingAlias>(types);

			res.addMethod('join', (a, sep, b) => a + sep + b);
			res.load(source.toJSON());

			const view = res.getSchema('user-view');

			expect(view.getField('first').getInfo().need).to.equal(
				FieldNeed.required,
			);
			expect(
				view.getPrimaryFields().map((field) => field.getReference()),
			).to.deep.equal(['userId']);
			expect(
				view.implode({
					id: 'u-1',
					name: {
						first: 'Ann',
						last: 'Lee',
					},
				}),
			).to.deep.equal({
				userId: 'u-1',
				first: 'Ann',
				last: 'Lee',
				sort: 'Lee, Ann',
			});
		});

		it('should throw when a source schema is not loaded yet', function () {
			const json = source.toJSON();
			const res = new Dictionary<TypingAlias>(types);

			let failed = false;
			try {
				res.loadSchema(json.schemas[1]);
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});

		it('should throw when a method is not added yet', function () {
			const res = new Dictionary<TypingAlias>(types);

			let failed = false;
			try {
				res.load(source.toJSON());
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});
	});
});
