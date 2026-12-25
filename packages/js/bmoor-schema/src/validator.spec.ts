import {expect} from 'chai';

import {Dictionary} from './dictionary.ts';
import {FieldNeed} from './field.interface.ts';
import {Field} from './field.ts';
import {Schema} from './schema.ts';
import type {TypingAlias} from './typing.interface.ts';
import {types} from './typing.ts';
import {validator} from './validator.ts';

describe('@bmoor/schema :: Validator', function () {
	let env: Dictionary<TypingAlias>;

	beforeEach(function () {
		env = new Dictionary<TypingAlias>(types);

		validator.setDictionary(env);
	});

	describe('validateField', function () {
		it('should return back nothing if fine', async function () {
			/*
			const field = new Field({
				path: 'foo',
				info: {
					type: 'string',
				},
			});
			*/

			const res = await validator.validateField(
				{
					value: 'bar',
				},
				new Field({
					path: 'value',
					info: {
						type: 'string',
					},
				}),
			);

			expect(res).to.equal(null);
		});

		it('should return back a string if failed', async function () {
			const res = await validator.validateField(
				{value: 123},
				new Field({
					path: 'value',
					info: {
						type: 'string',
					},
				}),
			);

			expect(res).to.equal('is not a string');
		});

		it('should handle null and required', async function () {
			const res = await validator.validateField(
				{value: null},
				new Field({
					path: 'value',
					info: {
						type: 'string',
						need: FieldNeed.required,
					},
				}),
			);

			expect(res).to.equal('is required');
		});

		it('should handle null and optional', async function () {
			const res = await validator.validateField(
				{value: null},
				new Field({
					path: 'value',
					info: {
						type: 'string',
						need: FieldNeed.optional,
					},
				}),
			);

			expect(res).to.equal('as optional field is null');
		});

		it('should handle null and nullable', async function () {
			const res = await validator.validateField(
				{value: null},
				new Field({
					path: 'value',
					info: {
						type: 'string',
						need: FieldNeed.nullable,
					},
				}),
			);

			expect(res).to.equal(null);
		});

		it('should handle undefined and required', async function () {
			const res = await validator.validateField(
				{value: undefined},
				new Field({
					path: 'value',
					info: {
						type: 'string',
						need: FieldNeed.required,
					},
				}),
			);

			expect(res).to.equal('is required');
		});

		it('should handle undefined and optional', async function () {
			const res = await validator.validateField(
				{value: undefined},
				new Field({
					path: 'value',
					info: {
						type: 'string',
						need: FieldNeed.optional,
					},
				}),
			);

			expect(res).to.equal(null);
		});

		it('should handle undefined and nullable', async function () {
			const res = await validator.validateField(
				{value: undefined},
				new Field({
					path: 'value',
					info: {
						type: 'string',
						need: FieldNeed.nullable,
					},
				}),
			);

			expect(res).to.equal(null);
		});

		describe('array', function () {
			it('should correctly run', async function () {
				const res = await validator.validateField(
					{
						value: ['bar'],
					},
					new Field({
						path: 'value',
						info: {
							isMany: true,
							type: 'string',
						},
					}),
				);

				expect(res).to.equal(null);
			});

			it('should correctly fail without an array', async function () {
				const res = await validator.validateField(
					{
						value: 'bar',
					},
					new Field({
						path: 'value',
						info: {
							isMany: true,
							type: 'string',
						},
					}),
				);

				expect(res).to.equal('expected array');
			});

			it('should correctly fail with bad inside data', async function () {
				const res = await validator.validateField(
					{
						value: [123],
					},
					new Field({
						path: 'value',
						info: {
							isMany: true,
							type: 'string',
						},
					}),
				);

				expect(res).to.equal('is not a string');
			});
		});

		describe('string', function () {
			it('should work', async function () {
				const res = await validator.validateField(
					{value: 'hello world'},
					new Field({
						path: 'value',
						info: {
							type: 'string',
						},
					}),
				);

				expect(res).to.equal(null);
			});

			it('should work fail on number', async function () {
				const res = await validator.validateField(
					{value: 123},
					new Field({
						path: 'value',
						info: {
							type: 'string',
						},
					}),
				);

				expect(res).to.equal('is not a string');
			});
		});

		describe('number', function () {
			it('should work as int', async function () {
				const res = await validator.validateField(
					{value: 123},
					new Field({
						path: 'value',
						info: {
							type: 'number',
						},
					}),
				);

				expect(res).to.equal(null);
			});

			it('should work as float', async function () {
				const res = await validator.validateField(
					{value: 12.3},
					new Field({
						path: 'value',
						info: {
							type: 'number',
						},
					}),
				);

				expect(res).to.equal(null);
			});

			it('should work fail on number', async function () {
				const res = await validator.validateField(
					{value: 'foo bar'},
					new Field({
						path: 'value',
						info: {
							type: 'number',
						},
					}),
				);

				expect(res).to.equal('is not a number');
			});

			it('should work as integer', async function () {
				const res = await validator.validateField(
					{value: 123},
					new Field({
						path: 'value',
						info: {
							type: 'int',
						},
					}),
				);

				expect(res).to.equal(null);
			});

			it('should fail as integer with float', async function () {
				const res = await validator.validateField(
					{value: 123.2},
					new Field({
						path: 'value',
						info: {
							type: 'int',
						},
					}),
				);

				expect(res).to.equal('is not integer');
			});

			it('should work as float', async function () {
				const res = await validator.validateField(
					{value: 123.2},
					new Field({
						path: 'value',
						info: {
							type: 'float',
						},
					}),
				);

				expect(res).to.equal(null);
			});

			it('should fail as float with integer', async function () {
				const res = await validator.validateField(
					{value: 123},
					new Field({
						path: 'value',
						info: {
							type: 'float',
						},
					}),
				);

				expect(res).to.equal('is integer');
			});
		});
	});

	describe('type : datetime', function () {
		it('should only take a real date', async function () {
			validator.setDictionary(new Dictionary<TypingAlias>(types));

			const field = new Field({
				path: 'value',
				info: {
					type: 'datetime',
				},
			});
			const res = [];

			for (const value of [
				new Date(0),
				new Date(NaN),
				'2024-01-02',
				null,
			]) {
				res.push(await validator.validateField({value}, field));
			}

			expect(res).to.deep.equal([
				null,
				'is not a date',
				'is not a date',
				null,
			]);
		});
	});

	describe('missing validations', function () {
		it('should still work', async function () {
			const myTypes = types.clone();
			const myEnv = new Dictionary<TypingAlias>(myTypes);

			validator.setDictionary(myEnv);

			myTypes.addType('missing', {
				alias: {
					json: 'junk',
					typescript: 'junk',
					python: 'junk',
				},
				validations: ['missing'],
			});

			expect(types.getType('missing')).to.equal(null);

			const res = await validator.validateField(
				{value: 'foo bar'},
				new Field({
					path: 'value',
					info: {
						type: 'missing',
					},
				}),
			);

			expect(res).to.equal(null);
		});
	});

	describe('validateSchema', function () {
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
						/**
						 * NOTE: all relationships don't need a mount point.  Some are just
						 * to let you know the relationship exists, but the nested data might
						 * not exist on the object.  Say a schema extends another, it could add
						 * the mount which the child schema requires more processing than the
						 * parent
						 */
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
	});
	describe('validateField - types', function () {
		it('should report an unknown type', async function () {
			const res = await validator.validateField(
				{
					value: 'foo',
				},
				new Field({
					path: 'value',
					info: {
						type: 'not-a-type',
					},
				}),
			);

			expect(res).to.equal('is an unknown type');
		});

		it('should enforce need when a type has no validations', async function () {
			const myTypes = types.clone();

			myTypes.addType('anything', {
				alias: {
					json: 'any',
					typescript: 'any',
					python: 'Any',
				},
				validations: [],
			});

			validator.setDictionary(new Dictionary<TypingAlias>(myTypes));

			const res = await validator.validateField(
				{},
				new Field({
					path: 'value',
					info: {
						type: 'anything',
						need: FieldNeed.required,
					},
				}),
			);

			expect(res).to.equal('is required');
		});
	});

	describe('validateSchema - mounts', function () {
		let dict: Dictionary<TypingAlias>;

		beforeEach(function () {
			dict = new Dictionary<TypingAlias>(types);

			dict.addSchema(
				new Schema({
					reference: 'child',
					info: {
						name: {
							type: 'string',
							need: FieldNeed.required,
						},
					},
					structure: [
						{
							path: 'name',
							ref: 'name',
						},
					],
				}),
			);

			dict.addSchema(
				new Schema({
					reference: 'parent',
					info: {
						id: {
							type: 'string',
						},
						favorite: {
							type: 'object',
						},
						children: {
							type: 'object',
							isMany: true,
						},
					},
					structure: [
						{
							path: 'id',
							ref: 'id',
						},
						{
							path: 'favorite',
							ref: 'favorite',
						},
						{
							path: 'children',
							ref: 'children',
						},
					],
					relationships: [
						{
							reference: 'favorite',
							type: 'toOne',
							mount: 'favorite',
							fields: ['id'],
							other: 'child',
							otherFields: ['name'],
						},
						{
							reference: 'children',
							type: 'toMany',
							mount: 'children',
							fields: ['id'],
							other: 'child',
							otherFields: ['name'],
						},
					],
				}),
			);

			validator.setDictionary(dict);
		});

		it('should pass valid nested data', async function () {
			const res = await validator.validateSchema(
				dict.getSchema('parent'),
				{
					id: 'p-1',
					favorite: {
						name: 'a',
					},
					children: [
						{
							name: 'b',
						},
						{
							name: 'c',
						},
					],
				},
			);

			expect(res).to.deep.equal([]);
		});

		it('should skip mounts with no data', async function () {
			const res = await validator.validateSchema(
				dict.getSchema('parent'),
				{
					id: 'p-1',
				},
			);

			expect(res).to.deep.equal([]);
		});

		it('should validate a toOne mount', async function () {
			const res = await validator.validateSchema(
				dict.getSchema('parent'),
				{
					id: 'p-1',
					favorite: {},
				},
			);

			expect(res).to.deep.equal([
				{
					field: 'favorite.name',
					error: 'is required',
				},
			]);
		});

		it('should validate every item of a toMany mount', async function () {
			const res = await validator.validateSchema(
				dict.getSchema('parent'),
				{
					id: 'p-1',
					children: [
						{
							name: 'ok',
						},
						{},
						{
							name: 5,
						},
					],
				},
			);

			expect(res).to.deep.equal([
				{
					field: 'children[1].name',
					error: 'is required',
				},
				{
					field: 'children[2].name',
					error: 'is not a string',
				},
			]);
		});
	});

	describe('validateSchema - lists', function () {
		let dict: Dictionary<TypingAlias>;

		beforeEach(function () {
			dict = new Dictionary<TypingAlias>(types);

			dict.addSchema(
				new Schema({
					reference: 'child',
					info: {
						name: {
							type: 'string',
							need: FieldNeed.required,
						},
					},
					structure: {
						name: 'name',
					},
				}),
			);

			dict.addSchema(
				new Schema({
					reference: 'parent',
					info: {
						name: {
							type: 'string',
							need: FieldNeed.required,
						},
						tags: {
							type: 'string',
							isMany: true,
						},
						size: {
							type: 'number',
						},
						labels: {
							type: 'string',
							need: FieldNeed.required,
						},
						favorite: {
							type: 'object',
						},
					},
					structure: [
						{
							path: 'items[].name',
							ref: 'name',
						},
						{
							path: 'items[].tags',
							ref: 'tags',
						},
						{
							path: 'items[].parts[].size',
							ref: 'size',
						},
						{
							path: 'labels[]',
							ref: 'labels',
						},
						{
							path: 'items[].favorite',
							ref: 'favorite',
						},
					],
					relationships: [
						{
							reference: 'favorite',
							type: 'toOne',
							mount: 'favorite',
							fields: ['name'],
							other: 'child',
							otherFields: ['name'],
						},
					],
				}),
			);

			validator.setDictionary(dict);
		});

		it('should pass valid lists', async function () {
			const res = await validator.validateSchema(
				dict.getSchema('parent'),
				{
					items: [
						{
							name: 'a',
							tags: ['b', 'c'],
							parts: [
								{
									size: 1,
								},
							],
							favorite: {
								name: 'd',
							},
						},
						{
							name: 'e',
						},
					],
					labels: ['f'],
				},
			);

			expect(res).to.deep.equal([]);
		});

		it('should name the item each error is on', async function () {
			const res = await validator.validateSchema(
				dict.getSchema('parent'),
				{
					items: [
						{
							name: 'a',
							tags: 'b',
							favorite: {},
						},
						{
							parts: [
								{
									size: 1,
								},
								{
									size: 'c',
								},
							],
						},
						null,
					],
					labels: [1],
				},
			);

			expect(res).to.deep.equal([
				{
					field: 'items[1].name',
					error: 'is required',
				},
				{
					field: 'items[2].name',
					error: 'is required',
				},
				{
					field: 'items[0].tags',
					error: 'expected array',
				},
				{
					field: 'items[1].parts[1].size',
					error: 'is not a number',
				},
				{
					field: 'labels',
					error: 'is not a string',
				},
				{
					field: 'items[0].favorite.name',
					error: 'is required',
				},
			]);
		});

		it('should only check items that exist', async function () {
			const res = await validator.validateSchema(
				dict.getSchema('parent'),
				{},
			);

			expect(res).to.deep.equal([
				{
					field: 'labels',
					error: 'is required',
				},
			]);
		});

		it('should report something else in place of a list once', async function () {
			const res = await validator.validateSchema(
				dict.getSchema('parent'),
				{
					items: 'a',
					labels: ['b'],
				},
			);

			expect(res).to.deep.equal([
				{
					field: 'items',
					error: 'expected array',
				},
			]);
		});

		it('should return the first error from validateField', async function () {
			const res = await validator.validateField(
				{
					items: [
						{
							name: 'a',
						},
						{
							name: 1,
						},
					],
				},
				dict.getSchema('parent').getField('name'),
			);

			expect(res).to.equal('is not a string');
		});
	});
});
