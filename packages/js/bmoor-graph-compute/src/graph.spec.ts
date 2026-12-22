import {expect} from 'chai';

import {DatumOffset, DatumRange, mean} from '@bmoor/compute';
import {Context} from '@bmoor/context';

import type {GraphComputeDatumInterface} from './datum.interface.ts';
import {GraphExecutor} from './executor.ts';
import type {GraphComputeSelector} from './graph.interface.ts';
import {NodeValueSelector} from './graph.interface.ts';
import {GraphCompute, load} from './graph.ts';
import {GraphComputeLoader} from './graph/loader.ts';
import type {IntervalInterface} from './interval.interface.ts';
import {Interval} from './interval.ts';

describe('@bmoor/graph-compute::graph', function () {
	const schema = {
		intervals: [
			{
				ref: 'd-1',
				label: 'eins',
				order: 0,
			},
			{
				ref: 'd-2',
				label: 'zwei',
				order: 1,
			},
			{
				ref: 'd-3',
				label: 'drei',
				order: 2,
			},
		],
		sections: {
			'd-1': {
				root: {
					ref: '__root__',
					type: 'root',
				},
				nodes: [
					{
						ref: 'team-a',
						type: 'team',
						features: {
							'foo-bar': 1,
						},
					},
					{
						ref: 'pos-1',
						type: 'position',
						metadata: {
							which: 'qb',
						},
						parentRef: 'team-a',
					},
					{
						ref: 'player-1',
						type: 'player',
						metadata: {
							position: 'qb',
						},
						parentRef: 'pos-1',
					},
					{
						ref: 'pos-2',
						type: 'position',
						metadata: {
							which: 'wr',
						},
						parentRef: 'team-a',
					},
					{
						ref: 'player-2',
						type: 'player',
						parentRef: 'pos-2',
					},
					{
						ref: 'team-b',
						type: 'team',
					},
					{
						ref: 'pos-3',
						type: 'position',
						metadata: {
							which: 'qb',
						},
						parentRef: 'team-b',
					},
					{
						ref: 'player-3',
						type: 'player',
						metadata: {
							position: 'qb',
						},
						parentRef: 'pos-3',
					},
					{
						ref: 'pos-4',
						type: 'position',
						metadata: {
							which: 'wr',
						},
						parentRef: 'team-a',
					},
					{
						ref: 'player-4',
						type: 'player',
						parentRef: 'pos-4',
					},
					{
						ref: 'player-5',
						type: 'player',
						parentRef: 'pos-4',
					},
				],
				events: [
					{
						ref: 'game-1',
						features: {
							general: 2,
						},
						connections: [
							{
								nodeRef: 'team-a',
								features: {
									score: 21,
								},
							},
							{
								nodeRef: 'team-b',
								features: {
									score: 31,
								},
							},
							{
								nodeRef: 'player-1',
								features: {
									passing: 110,
									rushing: 110,
								},
							},
							{
								nodeRef: 'player-2',
								features: {
									receiving: 210,
								},
							},
							{
								nodeRef: 'player-3',
								features: {
									passing: 111,
									rushing: 111,
								},
							},
							{
								nodeRef: 'player-4',
								features: {
									receiving: 212,
								},
							},
						],
					},
				],
			},
			'd-2': {
				root: {
					ref: '__root__',
					type: 'root',
				},
				nodes: [
					{
						ref: 'team-a',
						type: 'team',
						features: {
							'foo-bar': 2,
						},
					},
					{
						ref: 'pos-1',
						type: 'position',
						metadata: {
							which: 'qb',
						},
						parentRef: 'team-a',
					},
					{
						ref: 'player-1',
						type: 'player',
						metadata: {
							position: 'qb',
						},
						parentRef: 'pos-1',
					},
					{
						ref: 'pos-2',
						type: 'position',
						metadata: {
							which: 'wr',
						},
						parentRef: 'team-a',
					},
					{
						ref: 'player-2',
						type: 'player',
						parentRef: 'pos-2',
					},
					{
						ref: 'team-b',
						type: 'team',
					},
					{
						ref: 'pos-3',
						type: 'position',
						metadata: {
							which: 'qb',
						},
						parentRef: 'team-b',
					},
					{
						ref: 'player-3',
						type: 'player',
						metadata: {
							position: 'qb',
						},
						parentRef: 'pos-3',
					},
					{
						ref: 'pos-4',
						type: 'position',
						metadata: {
							which: 'wr',
						},
						parentRef: 'team-b',
					},
					{
						ref: 'player-4',
						type: 'player',
						parentRef: 'pos-4',
					},
				],
				events: [
					{
						ref: 'game-2',
						features: {
							general: 2,
						},
						connections: [
							{
								nodeRef: 'team-a',
								features: {
									score: 22,
								},
							},
							{
								nodeRef: 'team-b',
								features: {
									score: 12,
								},
							},
							{
								nodeRef: 'player-1',
								features: {
									passing: 120,
									rushing: 120,
								},
							},
							{
								nodeRef: 'player-2',
								features: {
									passing: 220,
								},
							},
							{
								nodeRef: 'player-3',
								features: {
									passing: 121,
									rushing: 121,
								},
							},
							{
								nodeRef: 'player-4',
								features: {
									passing: 222,
								},
							},
						],
					},
				],
			},
			'd-3': {
				root: {
					ref: '__root__',
					type: 'root',
				},
				nodes: [
					{
						ref: 'team-a',
						type: 'team',
						features: {
							'foo-bar': 3,
						},
					},
					{
						ref: 'pos-1',
						type: 'position',
						metadata: {
							which: 'qb',
						},
						parentRef: 'team-a',
					},
					{
						ref: 'player-1',
						type: 'player',
						metadata: {
							position: 'qb',
						},
						parentRef: 'pos-1',
					},
					{
						ref: 'pos-2',
						type: 'position',
						metadata: {
							position: 'wr',
						},
						parentRef: 'team-a',
					},
					{
						ref: 'player-2',
						type: 'player',
						parentRef: 'pos-2',
					},
					{
						ref: 'team-b',
						type: 'team',
					},
					{
						ref: 'pos-3',
						type: 'position',
						metadata: {
							which: 'qb',
						},
						parentRef: 'team-b',
					},
					{
						ref: 'player-3',
						type: 'player',
						metadata: {
							position: 'qb',
						},
						parentRef: 'pos-3',
					},
					{
						ref: 'pos-4',
						type: 'position',
						metadata: {
							position: 'wr',
						},
						parentRef: 'team-a',
					},
					{
						ref: 'player-4',
						type: 'player',
						parentRef: 'pos-4',
					},
					{
						ref: 'player-5',
						type: 'player',
						parentRef: 'pos-4',
					},
				],
				events: [
					{
						ref: 'game-3',
						features: {
							general: 2,
						},
						connections: [
							{
								nodeRef: 'team-a',
								features: {
									score: 23,
								},
							},
							{
								nodeRef: 'team-b',
								features: {
									score: 33,
								},
							},
							{
								nodeRef: 'player-1',
								features: {
									passing: 130,
									rushing: 130,
								},
							},
							{
								nodeRef: 'player-2',
								features: {
									passing: 230,
								},
							},
							{
								nodeRef: 'player-3',
								features: {
									passing: 131,
									rushing: 131,
								},
							},
							{
								nodeRef: 'player-4',
								features: {
									passing: 232,
								},
							},
						],
					},
				],
			},
		},
	};

	let ctx: Context;
	let iGraph: GraphCompute = null;
	let i1: IntervalInterface = null;
	let i2: IntervalInterface = null;
	let i3: IntervalInterface = null;

	beforeEach(function () {
		ctx = new Context({});

		iGraph = load(ctx, schema);
		i1 = iGraph.getInterval('d-1');
		i2 = iGraph.getInterval('d-2');
		i3 = iGraph.getInterval('d-3');
	});

	it('should work with toJSON', function () {
		expect(iGraph.toJSON()).to.deep.equal(schema);
	});

	describe('::select', function () {
		it('should work on the node', async function () {
			const datum = iGraph.getDatum('team-a', i2);

			expect(
				await datum.getValue('foo-bar', () => null, {
					mode: NodeValueSelector.node,
				}),
			).to.deep.equal(2);
		});

		it('should work on the events', async function () {
			const datum = iGraph.getDatum('player-1', i2);

			expect(
				await datum.getValue('passing', () => null, {
					mode: NodeValueSelector.event,
				}),
			).to.deep.equal(120);
		});
	});

	describe('::select - other intervals', function () {
		function list(datums) {
			return datums.map(
				(datum) => datum.graph.interval.ref + ':' + datum.getReference(),
			);
		}

		it('should select across every interval', function () {
			const datum = iGraph.getDatum('team-b', i2);

			const res = datum.select({
				across: true,
				type: 'player',
			});

			// player-4 changes teams, so it's only here for the second interval
			expect(list(res)).to.deep.equal([
				'd-1:player-3',
				'd-2:player-3',
				'd-2:player-4',
				'd-3:player-3',
			]);
		});

		it('should select across from the root', function () {
			const datum = iGraph.getDatum('player-1', i2);

			const res = datum.select({
				across: true,
				root: true,
				type: 'team',
			});

			expect(list(res)).to.deep.equal([
				'd-1:team-a',
				'd-1:team-b',
				'd-2:team-a',
				'd-2:team-b',
				'd-3:team-a',
				'd-3:team-b',
			]);
		});

		it('should skip intervals the datum is not in', function () {
			const datum = iGraph.getDatum('player-5', i1);

			const res = datum.select({
				across: true,
			});

			expect(list(res)).to.deep.equal(['d-1:player-5', 'd-3:player-5']);
			expect(
				datum.select({
					interval: i2,
				}),
			).to.deep.equal([]);
		});

		it('should start from the same node in the other interval', function () {
			const datum = iGraph.getDatum('team-b', i1);

			const res = datum.select({
				interval: 'd-2',
				type: 'player',
			});

			expect(list(res)).to.deep.equal(['d-2:player-3', 'd-2:player-4']);
		});

		it('should not change the selector', function () {
			const datum = iGraph.getDatum('team-b', i1);
			const selector = {
				interval: 'd-2',
				root: true,
				type: 'team',
			};

			expect(list(datum.select(selector))).to.deep.equal([
				'd-2:team-a',
				'd-2:team-b',
			]);
			expect(list(datum.select(selector))).to.deep.equal([
				'd-2:team-a',
				'd-2:team-b',
			]);
		});
	});

	describe('interval order', function () {
		it('should not depend on the order rows are loaded', function () {
			const graph = new GraphCompute();
			const loader = new GraphComputeLoader({
				generateInterval: (row) =>
					new Interval(<string>row.week, parseInt(<string>row.week)),
			});

			loader.addNodeGenerator({
				type: 'team',
				ref: (row) => <string>row.team,
			});
			loader.loadDimensionalJSON(ctx, graph, [
				{
					week: '3',
					team: 'kc',
				},
				{
					week: '1',
					team: 'kc',
				},
			]);
			loader.loadDimensionalJSON(ctx, graph, [
				{
					week: '2',
					team: 'kc',
				},
			]);

			const datum = graph.getDatum('kc', '3');
			const res = graph.range(datum, 3);

			expect(res.map((d) => d.graph.interval.ref)).to.deep.equal([
				'3',
				'2',
				'1',
			]);
			expect(graph.offset(datum, 1).graph.interval.ref).to.equal('2');
			expect(
				graph.toJSON().intervals.map((interval) => interval.ref),
			).to.deep.equal(['1', '2', '3']);
		});
	});

	describe('::subSelect', function () {
		it('should work on the node', async function () {
			const datum = iGraph.getDatum('team-a', i2);

			const res = datum.select({
				type: 'player',
			});

			expect(
				await Promise.all(
					res.map((datum) => {
						return datum.getValue('passing', () => null, {
							mode: NodeValueSelector.event,
						});
					}),
				),
			).to.deep.equal([120, 220]);
		});
	});

	/*
	describe('::intervalSelect', function () {
		it('should work on the node', async function () {
			const datum = iGraph.select(i2, {
				reference: 'player-1',
			})[0];

			const res = iGraph.intervalSelect(datum, i1);

			expect(
				await res.getValue('passing', () => null, {mode:NodeValueSelector.event}),
			).to.deep.equal(110);
		});
	});
	*/
	describe('::rangeSelect', function () {
		it('should work on the node', async function () {
			const datum = iGraph.getDatum('team-a', i2);

			const res = iGraph.range(datum, 2);

			expect(
				await res[1].getValue('foo-bar', () => null, {}),
			).to.deep.equal(1);

			expect(
				await res[0].getValue('foo-bar', () => null, {}),
			).to.deep.equal(2);
		});

		it('should work on the events', async function () {
			const datum = iGraph.getDatum('player-1', i2);

			const res = iGraph.range(datum, 2);

			expect(
				await res[1].getValue('passing', () => null, {
					mode: NodeValueSelector.event,
				}),
			).to.deep.equal(110);

			expect(
				await res[0].getValue('passing', () => null, {
					mode: NodeValueSelector.event,
				}),
			).to.deep.equal(120);
		});

		it('should work range overflow', async function () {
			const datum = iGraph.select(null, {
				interval: i2,
				type: 'player',
				metadata: {
					position: 'qb',
				},
			})[0];

			const res = iGraph.range(datum, 3);

			expect(
				await res[1].getValue('passing', () => null, {
					mode: NodeValueSelector.event,
				}),
			).to.deep.equal(110);

			expect(
				await res[0].getValue('passing', () => null, {
					mode: NodeValueSelector.event,
				}),
			).to.deep.equal(120);
		});

		it('should work with range correct', async function () {
			const datum = iGraph.select(null, {
				interval: i3,
				type: 'player',
				metadata: {
					position: 'qb',
				},
			})[0];

			const res = iGraph.range(datum, 3);

			expect(
				await res[2].getValue('passing', () => null, {
					mode: NodeValueSelector.event,
				}),
			).to.deep.equal(110);

			expect(
				await res[1].getValue('passing', () => null, {
					mode: NodeValueSelector.event,
				}),
			).to.deep.equal(120);

			expect(
				await res[0].getValue('passing', () => null, {
					mode: NodeValueSelector.event,
				}),
			).to.deep.equal(130);
		});

		it('should work on the node with strict false', async function () {
			const datum = iGraph.getDatum('player-1', i2);

			// A positive range takes us back
			const res = iGraph.range(datum, 3, false);

			expect(
				await res[0].getValue('passing', () => null, {
					mode: NodeValueSelector.event,
				}),
			).to.deep.equal(120);

			expect(
				await res[1].getValue('passing', () => null, {
					mode: NodeValueSelector.event,
				}),
			).to.deep.equal(110);
		});

		it('should fail if strict and missing data', async function () {
			let failed = false;
			const datum = iGraph.getDatum('player-5', i1);

			try {
				iGraph.range(datum, 3, true);
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});

		it('should be ok if not strict and missing data', async function () {
			let failed = false;
			const datum = iGraph.getDatum('player-5', i1);

			try {
				iGraph.range(datum, 3, false);
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(false);
		});
	});

	describe('::range', function () {
		it('should go back past intervals the node is not in', function () {
			const datum = iGraph.getDatum('player-5', i3);

			const res = iGraph.range(datum, 2);

			expect(res.map((d) => d.graph.interval.ref)).to.deep.equal([
				'd-3',
				'd-1',
			]);
		});

		it('should fail if strict and the node is missing', function () {
			const datum = iGraph.getDatum('player-5', i3);

			let failed = false;
			try {
				iGraph.range(datum, 2, true);
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});
	});

	describe('::offset', function () {
		it('should go back to the last interval the node is in', function () {
			const datum = iGraph.getDatum('player-5', i3);

			const res = iGraph.offset(datum, 1);

			expect(res.graph.interval.ref).to.equal('d-1');
			expect(res.getReference()).to.equal('player-5');
		});

		it('should use the earliest interval if there is nothing before', function () {
			const graph = new GraphCompute();
			const loader = new GraphComputeLoader({
				generateInterval: (row) =>
					new Interval(<string>row.week, Number(row.week)),
			});

			loader.addNodeGenerator({
				type: 'team',
				ref: (row) => <string>row.team,
			});

			loader.loadDimensionalJSON(new Context({}), graph, [
				{
					week: '1',
					team: 'team-a',
				},
				{
					week: '2',
					team: 'team-b',
				},
				{
					week: '3',
					team: 'team-b',
				},
			]);

			const res = graph.offset(graph.getDatum('team-b', '3'), 2);

			expect(res.graph.interval.ref).to.equal('2');
			expect(res.getReference()).to.equal('team-b');
		});

		it('should fail if strict and the node is missing', function () {
			const datum = iGraph.getDatum('player-5', i3);

			let failed = false;
			try {
				iGraph.offset(datum, 1, true);
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});
	});

	describe('calculating', function () {
		it('should only calculate a shared value once', async function () {
			let count = 0;

			const passing = new DatumOffset<
				{value: number},
				GraphComputeDatumInterface<GraphComputeSelector>,
				GraphComputeSelector,
				GraphCompute
			>(
				'get-passing',
				{
					value: 'passing',
				},
				{
					offset: 0,
				},
			);
			const inner = new DatumRange<
				number,
				{mean: {value: number}},
				GraphComputeDatumInterface<GraphComputeSelector>,
				GraphComputeSelector,
				GraphCompute
			>(
				'passing-2',
				{
					mean: passing,
				},
				{
					range: 2,
					offset: 0,
					reducer: (values: {mean: {value: number}}[]) => {
						count++;

						return mean(values);
					},
				},
			);
			const outer = new DatumRange<
				number,
				{mean: number},
				GraphComputeDatumInterface<GraphComputeSelector>,
				GraphComputeSelector,
				GraphCompute
			>(
				'passing-2-3',
				{
					mean: inner,
				},
				{
					range: 3,
					offset: 0,
					reducer: mean,
				},
			);

			const res = await new GraphExecutor(iGraph).calculate(
				[
					iGraph.getDatum('player-1', i1),
					iGraph.getDatum('player-1', i2),
					iGraph.getDatum('player-1', i3),
				],
				outer,
			);

			// 110, 115 and 125 for each week
			expect(res).to.deep.equal([110, 112.5, 350 / 3]);
			expect(count).to.equal(3);
		});

		it('should try again after a failure', async function () {
			const datum = iGraph.getDatum('player-1', i1);

			let failed = false;
			try {
				await datum.getValue(
					'broken',
					async () => {
						throw new Error('not yet');
					},
					{},
				);
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			const res = await datum.getValue('broken', async () => 1, {});

			expect(failed).to.equal(true);
			expect(res).to.equal(1);
		});
	});
});
