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
	let dict: Dictionary<TypingAlias>;
	let user: Schema;
	let userView: Schema;
	let first: SyntheticField;
	let last: SyntheticField;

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

		first = new SyntheticField({
			ref: 'first',
			path: 'name.first',
			extends: user.getField('first'),
		});
		last = new SyntheticField({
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
					method: 'fullName',
				}),
			],
		});

		dict = new Dictionary<TypingAlias>(types);
		dict.addMethod('fullName', (a, b) => a + ' ' + b);
		dict.addSchema(user);
		dict.addSchema(userView);
	});

	describe('::connect', function () {
		function buildView(args: SyntheticField[], method: string) {
			return new Schema({
				reference: 'user-view-2',
				structure: [
					first,
					last,
					new SyntheticComputedField({
						ref: 'full',
						path: 'name.full',
						info: {
							type: 'string',
						},
						arguments: args,
						method,
					}),
				],
			});
		}

		it('should throw if the method is not registered', function () {
			let failed = false;
			try {
				dict.addSchema(buildView([first, last], 'notThere'));
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});

		it('should throw if the arguments do not match the method', function () {
			let failed = false;
			try {
				dict.addSchema(buildView([first], 'fullName'));
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});

		it('should throw on read if it was never connected', function () {
			const view = buildView([first, last], 'fullName');

			let failed = false;
			try {
				view.getField('full').read({
					name: {
						first: 'Ann',
						last: 'Lee',
					},
				});
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});
	});

	describe('constants', function () {
		let sorted: Schema;

		beforeEach(function () {
			sorted = new Schema({
				reference: 'user-sorted',
				structure: [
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
			});

			dict.addMethod('join', (a, sep, b) => a + sep + b);
			dict.addSchema(sorted);
		});

		it('should pass constants through as they are', function () {
			const res = sorted.getField('sort').read({
				name: {
					first: 'Ann',
					last: 'Lee',
				},
			});

			expect(res).to.equal('Lee, Ann');
		});

		it('should count constants against the method arguments', function () {
			const view = new Schema({
				reference: 'user-sorted-2',
				structure: [
					first,
					last,
					new SyntheticComputedField({
						ref: 'sort',
						path: 'sort',
						info: {
							type: 'string',
						},
						arguments: [last, first],
						method: 'join',
					}),
				],
			});

			let failed = false;
			try {
				dict.addSchema(view);
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});

		it('should write constants into the json as they are', function () {
			const res = sorted.getField('sort').toJSON();

			expect(res).to.deep.equal({
				ref: 'sort',
				path: 'sort',
				info: {
					type: 'string',
				},
				arguments: [
					{
						schema: 'user-sorted',
						field: 'last',
					},
					', ',
					{
						schema: 'user-sorted',
						field: 'first',
					},
				],
				method: 'join',
			});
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
			validator.setDictionary(dict);

			const res = await validator.validateSchema(userView, {
				name: {
					first: 'Ann',
				},
			});

			expect(res).to.deep.equal([
				{
					field: 'name.last',
					error: 'is required',
				},
			]);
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
				method: 'fullName',
			});
		});
	});
});
