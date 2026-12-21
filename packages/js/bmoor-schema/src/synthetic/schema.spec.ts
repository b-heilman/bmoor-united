import {expect} from 'chai';

import {Dictionary} from '../dictionary.ts';
import {FieldNeed} from '../field.interface.ts';
import {Schema} from '../schema.ts';
import type {TypingAlias} from '../typing.interface.ts';
import {types} from '../typing.ts';
import {validator} from '../validator.ts';
import {SyntheticField} from './field.ts';

describe('@bmoor/schema :: SyntheticSchema', function () {
	let user: Schema;
	let userUpdate: Schema;

	beforeEach(function () {
		user = new Schema({
			reference: 'user',
			info: {
				id: {
					type: 'string',
					primary: true,
				},
				name: {
					type: 'string',
					need: FieldNeed.required,
				},
			},
			structure: [
				{
					path: 'id',
					ref: 'id',
				},
				{
					path: 'name',
					ref: 'name',
				},
			],
		});

		userUpdate = new Schema({
			reference: 'user-update',
			structure: [
				new SyntheticField({
					ref: 'userId',
					path: 'user.id',
					extends: user.getField('id'),
				}),
				new SyntheticField({
					ref: 'userName',
					path: 'user.name',
					extends: user.getField('name'),
				}),
			],
		});
	});

	describe('::getFields', function () {
		it('should register its fields', function () {
			const field = userUpdate.getField('userId');

			expect(userUpdate.getFields().length).to.equal(2);
			expect(field.getSchema()).to.equal(userUpdate);
			expect(field.getType()).to.equal('string');
		});

		it('should inherit primary from the source field', function () {
			const res = userUpdate
				.getPrimaryFields()
				.map((field) => field.getReference());

			expect(res).to.deep.equal(['userId']);
		});
	});

	describe('implode / explode', function () {
		it('should use its own paths', function () {
			const res = userUpdate.implode({
				user: {
					id: 'u-1',
					name: 'Ann',
				},
			});

			expect(res).to.deep.equal({
				userId: 'u-1',
				userName: 'Ann',
			});

			expect(userUpdate.explode(res)).to.deep.equal({
				user: {
					id: 'u-1',
					name: 'Ann',
				},
			});
		});
	});

	describe('::toJSON', function () {
		it('should point back to the source schema', function () {
			expect(userUpdate.toJSON()).to.deep.equal({
				reference: 'user-update',
				structure: [
					{
						ref: 'userId',
						path: 'user.id',
						source: {
							schema: 'user',
							field: 'id',
						},
					},
					{
						ref: 'userName',
						path: 'user.name',
						source: {
							schema: 'user',
							field: 'name',
						},
					},
				],
			});
		});
	});

	describe('validation', function () {
		it('should use the source field rules', async function () {
			validator.setDictionary(new Dictionary<TypingAlias>(types));

			const res = await validator.validateSchema(userUpdate, {
				user: {
					id: 'u-1',
				},
			});

			expect(res).to.deep.equal([
				{
					field: 'user.name',
					error: 'is required',
				},
			]);
		});
	});
});
