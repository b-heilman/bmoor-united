import {expect} from 'chai';

import {buildMatcher, offsetRows, selectRows, sortRows} from './rows.ts';

describe('@bmoor/modeling :: query/rows', function () {
	const rows = [
		{
			id: 'a',
			score: 10,
			owner: {
				name: 'Bob',
			},
			tags: [
				{
					name: 'red',
				},
				{
					name: 'blue',
				},
			],
		},
		{
			id: 'b',
			score: 2,
			owner: {
				name: 'Ann',
			},
			tags: [],
		},
		{
			id: 'c',
			score: null,
			owner: null,
		},
		{
			id: 'd',
			score: 10,
			owner: {
				name: 'Ann',
			},
			tags: [
				{
					name: 'blue',
				},
			],
		},
	];

	describe('::buildMatcher', function () {
		it('should match everything without a where', function () {
			const res = rows.filter(buildMatcher());

			expect(res.map((row) => row.id)).to.deep.equal(['a', 'b', 'c', 'd']);
		});

		it('should support eq', function () {
			const res = rows.filter(
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'score',
							operator: 'eq',
							value: 10,
						},
					],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal(['a', 'd']);
		});

		it('should support lt', function () {
			const res = rows.filter(
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'score',
							operator: 'lt',
							value: 10,
						},
					],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal(['b']);
		});

		it('should support lte', function () {
			const res = rows.filter(
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'score',
							operator: 'lte',
							value: 10,
						},
					],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal(['a', 'b', 'd']);
		});

		it('should support gt', function () {
			const res = rows.filter(
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'score',
							operator: 'gt',
							value: 10,
						},
					],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal([]);
		});

		it('should support gte', function () {
			const res = rows.filter(
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'score',
							operator: 'gte',
							value: 10,
						},
					],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal(['a', 'd']);
		});

		it('should support in', function () {
			const res = rows.filter(
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'id',
							operator: 'in',
							value: ['a', 'c', 'z'],
						},
					],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal(['a', 'c']);
		});

		it('should match nothing for an empty in', function () {
			const res = rows.filter(
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'id',
							operator: 'in',
							value: [],
						},
					],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal([]);
		});

		it('should match null against null and missing values', function () {
			const res = rows.filter(
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'owner.name',
							operator: 'eq',
							value: null,
						},
					],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal(['c']);
		});

		it('should never match an undefined value', function () {
			const res = rows.filter(
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'score',
							operator: 'eq',
							value: undefined,
						},
					],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal([]);
		});

		it('should not mix types', function () {
			const res = rows.filter(
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'score',
							operator: 'gt',
							value: '1',
						},
					],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal([]);
		});

		it('should read nested paths', function () {
			const res = rows.filter(
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'owner.name',
							operator: 'eq',
							value: 'Ann',
						},
					],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal(['b', 'd']);
		});

		it('should read rows that are flat by storage path', function () {
			const res = [
				{
					id: 'x',
					'owner.name': 'Bob',
				},
				{
					id: 'y',
					'owner.name': 'Ann',
				},
			].filter(
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'owner.name',
							operator: 'eq',
							value: 'Ann',
						},
					],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal(['y']);
		});

		it('should match a list path when any item does', function () {
			const res = rows.filter(
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'tags[].name',
							operator: 'eq',
							value: 'blue',
						},
					],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal(['a', 'd']);
		});

		it('should compare dates by their time', function () {
			const res = [
				{
					id: 'x',
					at: new Date('2024-01-01'),
				},
				{
					id: 'y',
					at: new Date('2024-01-02'),
				},
			].filter(
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'at',
							operator: 'eq',
							value: new Date('2024-01-02'),
						},
					],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal(['y']);
		});

		it('should nest and / or', function () {
			const res = rows.filter(
				buildMatcher({
					join: 'or',
					conditions: [
						{
							series: 'item',
							path: 'id',
							operator: 'eq',
							value: 'c',
						},
						{
							join: 'and',
							conditions: [
								{
									series: 'item',
									path: 'score',
									operator: 'eq',
									value: 10,
								},
								{
									series: 'item',
									path: 'owner.name',
									operator: 'eq',
									value: 'Ann',
								},
							],
						},
					],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal(['c', 'd']);
		});

		it('should match everything for an empty and', function () {
			const res = rows.filter(
				buildMatcher({
					conditions: [],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal(['a', 'b', 'c', 'd']);
		});

		it('should match nothing for an empty or', function () {
			const res = rows.filter(
				buildMatcher({
					join: 'or',
					conditions: [],
				}),
			);

			expect(res.map((row) => row.id)).to.deep.equal([]);
		});

		it('should throw on an unknown operator', function () {
			let failed = false;
			try {
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'id',
							operator: <'eq'>'like',
							value: 'a',
						},
					],
				});
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});

		it('should throw when in is not given an array', function () {
			let failed = false;
			try {
				buildMatcher({
					conditions: [
						{
							series: 'item',
							path: 'id',
							operator: <'eq'>'in',
							value: 'a',
						},
					],
				});
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});
	});

	describe('::sortRows', function () {
		it('should put nulls first when ascending', function () {
			const res = sortRows(rows, [
				{
					series: 'item',
					path: 'score',
					ascending: true,
				},
			]);

			expect(res.map((row) => row.id)).to.deep.equal(['c', 'b', 'a', 'd']);
		});

		it('should put nulls last when descending', function () {
			const res = sortRows(rows, [
				{
					series: 'item',
					path: 'score',
					ascending: false,
				},
			]);

			expect(res.map((row) => row.id)).to.deep.equal(['a', 'd', 'b', 'c']);
		});

		it('should break ties with the next sort', function () {
			const res = sortRows(rows, [
				{
					series: 'item',
					path: 'owner.name',
					ascending: true,
				},
				{
					series: 'item',
					path: 'score',
					ascending: false,
				},
			]);

			expect(res.map((row) => row.id)).to.deep.equal(['c', 'd', 'b', 'a']);
		});

		it('should leave the original list alone', function () {
			const res = sortRows(rows, [
				{
					series: 'item',
					path: 'score',
					ascending: true,
				},
			]);

			expect(res.map((row) => row.id)).to.deep.equal(['c', 'b', 'a', 'd']);
			expect(rows.map((row) => row.id)).to.deep.equal([
				'a',
				'b',
				'c',
				'd',
			]);
		});
	});

	describe('::offsetRows', function () {
		it('should return one page', function () {
			const res = offsetRows(rows, {
				start: '1',
				limit: 2,
			});

			expect(res.map((row) => row.id)).to.deep.equal(['b', 'c']);
		});

		it('should stop at the end of the rows', function () {
			const res = offsetRows(rows, {
				start: '3',
				limit: 5,
			});

			expect(res.map((row) => row.id)).to.deep.equal(['d']);
		});

		it('should throw when the start is not a position', function () {
			let failed = false;
			try {
				offsetRows(rows, {
					start: 'abc',
					limit: 1,
				});
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});
	});

	describe('::selectRows', function () {
		it('should filter, then sort, then offset', function () {
			const res = selectRows(rows, {
				select: {
					models: [
						{
							name: 'item',
							fields: [],
						},
					],
					sorts: [
						{
							series: 'item',
							path: 'owner.name',
							ascending: false,
						},
					],
					offset: {
						start: '1',
						limit: 1,
					},
				},
				where: {
					conditions: [
						{
							series: 'item',
							path: 'score',
							operator: 'gt',
							value: 1,
						},
					],
				},
			});

			expect(res.map((row) => row.id)).to.deep.equal(['b']);
		});

		it('should throw on a join', function () {
			let failed = false;
			try {
				selectRows(rows, {
					select: {
						models: [
							{
								name: 'item',
								fields: [],
							},
							{
								name: 'owner',
								fields: [],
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
});
