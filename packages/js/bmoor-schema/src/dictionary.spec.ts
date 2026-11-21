import {expect} from 'chai';

import {Dictionary} from './dictionary.ts';
import {FieldNeed} from './field.interface.ts';
import {Schema} from './schema.ts';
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
						type: 'array',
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
});
