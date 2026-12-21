import {expect} from 'chai';

import {Dictionary} from '../dictionary.ts';
import {FieldNeed} from '../field.interface.ts';
import {Schema} from '../schema.ts';
import type {TypingAlias} from '../typing.interface.ts';
import {types} from '../typing.ts';
import {validator} from '../validator.ts';
import {SyntheticComputedField} from './computed.ts';
import {SyntheticField} from './field.ts';

describe('@bmoor/schema :: SyntheticComputedField', function () {
	let user: Schema;
	let userView: Schema;

	beforeEach(function () {
		user = new Schema({
			reference: 'user',
			info: {
				first: {
					type: 'string',
					need: FieldNeed.required,
				},
				last: {
					type: 'string',
					need: FieldNeed.required,
				},
			},
			structure: [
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

		userView = new Schema({
			reference: 'user-view',
			structure: [
				first,
				last,
				new SyntheticComputedField({
					ref: 'full',
					path: 'name.full',
					info: {
						type: 'string',
					},
					arguments: [first, last],
					fn: (a, b) => a + ' ' + b,
				}),
			],
		});
	});

	describe('::read', function () {
		it('should calculate from all of its arguments', function () {
			const res = userView.getField('full').read({
				name: {
					first: 'Ann',
					last: 'Lee',
				},
			});

			expect(res).to.equal('Ann Lee');
		});
	});

	describe('::write', function () {
		it('should not write anything', function () {
			const res = {};
			userView.getField('full').write(res, 'Bob Ray');

			expect(res).to.deep.equal({});
		});
	});

	describe('implode / explode', function () {
		it('should include the value on implode, but not write it back', function () {
			const res = userView.implode({
				name: {
					first: 'Ann',
					last: 'Lee',
				},
			});

			expect(res).to.deep.equal({
				first: 'Ann',
				last: 'Lee',
				full: 'Ann Lee',
			});

			expect(userView.explode(res)).to.deep.equal({
				name: {
					first: 'Ann',
					last: 'Lee',
				},
			});
		});
	});

	describe('validation', function () {
		it('should skip the computed field', async function () {
			validator.setDictionary(new Dictionary<TypingAlias>(types));

			const res = await validator.validateSchema(userView, {
				name: {
					first: 'Ann',
				},
			});

			expect(res).to.deep.equal(['is required']);
		});
	});

	describe('::toJSON', function () {
		it('should point back to its arguments', function () {
			const res = userView.getField('full').toJSON();

			expect(res).to.deep.equal({
				ref: 'full',
				path: 'name.full',
				info: {
					type: 'string',
				},
				arguments: [
					{
						schema: 'user-view',
						field: 'first',
					},
					{
						schema: 'user-view',
						field: 'last',
					},
				],
				fn: "(a, b) => a + ' ' + b",
			});
		});
	});
});
