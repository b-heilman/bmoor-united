import {expect} from 'chai';

import type {ContextualError} from '@bmoor/error';

import {converter} from './converter.ts';
import {hooks} from './hooker.ts';
import type {ModelSettings} from './model.interface.ts';
import {Model} from './model.ts';
import {ModelContext} from './model/context.ts';

describe('@bmoor/modeling :: timestamp', function () {
	const time = 1704153600000;
	const text = '2024-01-02T00:00:00.000Z';

	function makeModel(settings: Partial<ModelSettings> = {}): Model {
		return new Model(
			new ModelContext(hooks, converter),
			Object.assign(
				{
					reference: 'junk',
					info: {
						id: {
							type: 'string',
							primary: true,
						},
						inMs: {
							type: 'timestamp_ms',
						},
						inS: {
							type: 'timestamp_s',
						},
						list: {
							type: 'timestamp_s',
							isMany: true,
						},
						seen: {
							type: 'timestamp_ms',
						},
						date: {
							type: 'datetime',
						},
						dateList: {
							type: 'datetime',
							isMany: true,
						},
					},
					structure: {
						id: 'id',
						dates: {
							ms: 'inMs',
							s: 'inS',
							date: 'date',
						},
						list: 'list',
						dateList: 'dateList',
						views: [
							{
								seen: 'seen',
							},
						],
					},
				},
				settings,
			),
		);
	}

	describe('converter', function () {
		it('should go between text, ms, and seconds', function () {
			const res = [
				converter.getConverter('string', 'timestamp_ms')(text),
				converter.getConverter('string', 'timestamp_s')(text),
				converter.getConverter('timestamp_ms', 'string')(time),
				converter.getConverter('timestamp_s', 'string')(time / 1000),
				converter.getConverter('timestamp_ms', 'timestamp_s')(time + 999),
				converter.getConverter('timestamp_s', 'timestamp_ms')([5, null]),
			];

			expect(res).to.deep.equal([
				time,
				time / 1000,
				text,
				text,
				time / 1000,
				[5000, null],
			]);
		});

		it('should go between dates and the rest', function () {
			const date = new Date(time);
			const res = [
				converter.getConverter('string', 'datetime')(text),
				converter.getConverter('datetime', 'string')([date, null]),
				converter.getConverter('datetime', 'timestamp_s')(date),
				converter.getConverter('timestamp_s', 'datetime')(time / 1000),
			];

			expect(res).to.deep.equal([date, [text, null], time / 1000, date]);
		});

		it('should fail on what is not a date', function () {
			const read = converter.getConverter('string', 'timestamp_ms');
			const res = ['yesterday', '', '1704153600000', 5].map((value) => {
				try {
					return read(value);
				} catch (ex) {
					return (<ContextualError>ex).contexts[0].code;
				}
			});

			expect(res).to.deep.equal([
				'BM_MODELING_DATE',
				'BM_MODELING_DATE',
				'BM_MODELING_DATE',
				'BM_MODELING_DATE',
			]);
		});
	});

	describe('::inflate', function () {
		const internal = {
			id: 'a',
			dates: {
				ms: time,
				s: time / 1000,
				date: new Date(time),
			},
			list: [time / 1000, null],
			dateList: [new Date(time)],
			views: [
				{
					seen: time,
					other: 1,
				},
				{
					other: 2,
				},
			],
			extra: true,
		};
		const external = {
			id: 'a',
			dates: {
				ms: text,
				s: text,
				date: text,
			},
			list: [text, null],
			dateList: [text],
			views: [
				{
					seen: text,
					other: 1,
				},
				{
					other: 2,
				},
			],
			extra: true,
		};

		it('should be a string on the outside', function () {
			const model = makeModel();
			const original = structuredClone(internal);
			const res = model.inflate(internal);

			expect(res).to.deep.equal(external);
			expect(model.fromInflated(res)).to.deep.equal(internal);
			expect(internal).to.deep.equal(original);
		});

		it('should leave alone what is missing', function () {
			const model = makeModel();
			const res = model.fromInflated({
				id: 'a',
				dates: null,
				views: null,
			});

			expect(res).to.deep.equal({
				id: 'a',
				dates: null,
				views: null,
			});
		});

		it('should work with an external structure', function () {
			const model = makeModel({
				external: {
					id: 'id',
					at: 'inS',
				},
			});
			const res = model.inflate(internal);

			expect(res).to.deep.equal({
				id: 'a',
				at: text,
			});
			expect(model.fromInflated(res)['dates']).to.deep.equal({
				s: time / 1000,
			});
		});

		it('should stay a number when external says so', function () {
			const model = makeModel({
				info: {
					id: {
						type: 'string',
						primary: true,
					},
					inMs: {
						type: 'timestamp_ms',
						external: 'timestamp_ms',
					},
					inS: {
						type: 'timestamp_s',
						external: 'string',
					},
				},
				structure: {
					id: 'id',
					ms: 'inMs',
					s: 'inS',
				},
			});
			const res = model.inflate({
				id: 'a',
				ms: time,
				s: time / 1000,
			});

			expect(res).to.deep.equal({
				id: 'a',
				ms: time,
				s: text,
			});
		});
	});

	describe('hooks', function () {
		it('should write what the type counts', function () {
			const model = makeModel({
				info: {
					id: {
						type: 'string',
						primary: true,
					},
					ms: {
						type: 'timestamp_ms',
					},
					s: {
						type: 'timestamp_s',
					},
					text: {
						type: 'string',
					},
					date: {
						type: 'datetime',
					},
				},
				structure: {
					id: 'id',
					ms: 'ms',
					s: 's',
					text: 'text',
					date: 'date',
				},
				hooks: {
					ms: 'createTimestamp',
					s: 'createTimestamp',
					text: 'createTimestamp',
					date: 'createTimestamp',
				},
			});

			const before = Date.now();
			const res = <{ms: number; s: number; text: string; date: Date}>(
				model.onCreate({})
			);
			const after = Date.now();

			expect(res.ms >= before && res.ms <= after).to.equal(true);
			expect(
				res.s >= Math.floor(before / 1000) &&
					res.s <= Math.floor(after / 1000),
			).to.equal(true);
			expect(
				Date.parse(res.text) >= before && Date.parse(res.text) <= after,
			).to.equal(true);
			expect(
				res.date.getTime() >= before && res.date.getTime() <= after,
			).to.equal(true);
		});
	});
});
