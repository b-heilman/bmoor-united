import {expect} from 'chai';

import {fitRow, fitValue, pickRows} from './values.ts';

describe('@bmoor/modeling :: query/values', function () {
	describe('::fitValue', function () {
		function fitAll(type: string, values: unknown[]): unknown[] {
			const field = {
				path: 'v',
				type,
			};

			return values.map((value) => {
				try {
					return fitValue(field, value);
					// eslint-disable-next-line
				} catch (ex) {
					return 'failed';
				}
			});
		}

		it('should force text', function () {
			const res = fitAll('string', [
				'007',
				10,
				10n,
				true,
				'',
				new Date(0),
				null,
				undefined,
			]);

			expect(res).to.deep.equal([
				'007',
				'10',
				'10',
				'true',
				'',
				'1970-01-01T00:00:00.000Z',
				null,
				undefined,
			]);
		});

		it('should force numbers', function () {
			const res = fitAll('number', ['1.50', ' 7 ', 10n, '', 'abc', true]);

			expect(res).to.deep.equal([1.5, 7, 10, null, 'failed', 'failed']);
		});

		it('should not lose digits of an int', function () {
			const res = fitAll('int', ['5', '1.5', '12345678901234567890']);

			expect(res).to.deep.equal([5, 'failed', 'failed']);
		});

		it('should turn dates into timestamps', function () {
			const res = fitAll('timestamp_ms', [
				new Date(1704153600000),
				'2024-01-02',
				'2024-01-02 00:00',
				'2024-01-02T01:00:00.000+01:00',
				'01/02/2024',
				1.5,
			]);

			expect(res).to.deep.equal([
				1704153600000,
				1704153600000,
				1704153600000,
				1704153600000,
				'failed',
				'failed',
			]);
		});

		it('should turn dates into seconds', function () {
			const res = fitAll('timestamp_s', [
				new Date(1704153600999),
				'2024-01-02',
				1704153600,
				'1704153600',
				'abc',
			]);

			expect(res).to.deep.equal([
				1704153600,
				1704153600,
				1704153600,
				1704153600,
				'failed',
			]);
		});

		it('should turn text and numbers into dates', function () {
			const res = fitAll('datetime', [
				new Date(1704153600000),
				'2024-01-02',
				'2024-01-02 01:00:00+01',
				1704153600000,
				'',
				'abc',
				new Date(NaN),
			]);

			expect(res).to.deep.equal([
				new Date(1704153600000),
				new Date(1704153600000),
				new Date(1704153600000),
				new Date(1704153600000),
				null,
				'failed',
				'failed',
			]);
		});

		it('should force booleans', function () {
			const res = fitAll('boolean', [
				'TRUE',
				'false',
				1,
				'0',
				false,
				'',
				'yes',
			]);

			expect(res).to.deep.equal([
				true,
				false,
				true,
				false,
				false,
				null,
				'failed',
			]);
		});

		it('should fit every item of a list', function () {
			const res = fitValue(
				{
					path: 'v',
					type: 'number',
					isMany: true,
				},
				['1', 2],
			);

			expect(res).to.deep.equal([1, 2]);
		});
	});

	describe('::pickRows', function () {
		it('should only keep the fields', function () {
			const rows = [
				{
					id: 'a',
					old: 1,
					info: {
						views: null,
						old: 1,
					},
					// the second one shouldn't move up
					items: [
						{
							old: 1,
						},
						{
							name: 'x',
							old: 1,
						},
					],
					scores: [1, 2],
					extra: {
						any: 'thing',
					},
				},
				{
					id: 'b',
					info: null,
					items: [],
					'owner.name': 'Ann',
					'owner.old': 1,
				},
			];
			const before = structuredClone(rows);

			const res = pickRows(
				rows,
				[
					'id',
					'info.views',
					'items[].name',
					'scores[]',
					'extra.any',
					'extra',
					'owner.name',
				].map((path) => ({
					path,
				})),
			);

			expect(res).to.deep.equal([
				{
					id: 'a',
					info: {
						views: null,
					},
					items: [
						{},
						{
							name: 'x',
						},
					],
					scores: [1, 2],
					extra: {
						any: 'thing',
					},
				},
				{
					id: 'b',
					info: null,
					items: [],
					'owner.name': 'Ann',
				},
			]);
			expect(rows).to.deep.equal(before);
			expect(pickRows(rows)).to.deep.equal(before);
		});
	});

	describe('::fitRow', function () {
		it('should nest and type fields, and leave the rest', function () {
			const res = fitRow(
				{
					id: 1,
					'info.views': '5',
					items: [
						{
							count: '1',
							extra: '1',
						},
					],
					'other.count': '1',
				},
				[
					{
						path: 'id',
						type: 'string',
					},
					{
						path: 'info.views',
						type: 'number',
					},
					{
						path: 'items[].count',
						type: 'number',
					},
				],
			);

			expect(res).to.deep.equal({
				id: '1',
				info: {
					views: 5,
				},
				items: [
					{
						count: 1,
						extra: '1',
					},
				],
				'other.count': '1',
			});
		});
	});
});
