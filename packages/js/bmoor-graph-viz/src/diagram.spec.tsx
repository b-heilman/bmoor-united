import {renderToStaticMarkup} from 'react-dom/server';

import {expect} from 'chai';

import {Context} from '@bmoor/context';
import type {GraphComputeJSON} from '@bmoor/graph-compute';
import {
	GraphCompute,
	GraphComputeLoader,
	Interval,
} from '@bmoor/graph-compute';

import {getSeries, getShade, joinDiagrams} from './diagram.ts';
import {
	FeatureTable,
	GraphDiagram,
	IntervalDiagram,
	NodeDetails,
	buildDiagram,
	buildFeatureGrid,
	getFeatures,
	getGraphs,
	getIntervals,
	getTypes,
	readFeature,
} from './index.ts';

function nothing() {
	return null;
}

describe('@bmoor/graph-viz :: diagram', function () {
	// from a real graph, so this breaks when its json changes
	const graph = new GraphCompute();
	const loader = new GraphComputeLoader({
		generateInterval: (row) =>
			new Interval(String(row.week), Number(row.week), 'Week ' + row.week),
	});

	loader.addNodeGenerator({
		type: 'team',
		ref: (row) => String(row.team),
		edges: {
			opponent: (row) => String(row.other).split(' ').filter(Boolean),
		},
	});
	loader.addNodeGenerator({
		type: 'player',
		ref: (row) => String(row.name),
		parentRef: (row) => String(row.team),
	});
	loader.addEventGenerator({
		ref: (row) => String(row.game),
		connections: [
			{
				nodeRef: (row) => String(row.name),
				features: ['rush'],
			},
		],
	});
	loader.loadDimensionalArray(new Context({}), graph, [
		['week', 'game', 'team', 'other', 'name', 'rush'],
		['2', 'g-2', 'kc', '', 'pacheco', 120],
		['1', 'g-1', 'kc', 'buf', 'pacheco', 80],
		['1', 'g-1', 'buf', 'kc', 'cook', 100],
	]);

	const data: GraphComputeJSON = graph.toJSON();

	describe('buildDiagram', function () {
		it('should link parents and edges', function () {
			const res = buildDiagram(data.sections['1']);

			expect(res.nodes.map(({ref, type}) => [ref, type])).to.deep.equal([
				['kc', 'team'],
				['buf', 'team'],
				['pacheco', 'player'],
				['cook', 'player'],
			]);
			expect(
				res.links.map(({from, to, label, end}) => [from, to, label, end]),
			).to.deep.equal([
				['pacheco', 'kc', undefined, 'none'],
				['cook', 'buf', undefined, 'none'],
				['kc', 'buf', 'opponent', 'none'],
			]);
		});

		it('should add events when asked', function () {
			const res = buildDiagram(data.sections['1'], {
				showEvents: true,
			});

			expect(
				res.links
					.filter(({from}) => from === 'event:g-1')
					.map(({to}) => to),
			).to.deep.equal(['pacheco', 'cook']);
		});
	});

	describe('getIntervals', function () {
		it('should go by order', function () {
			const res = getIntervals({
				intervals: data.intervals.slice(0).reverse(),
				sections: data.sections,
			});

			expect(res.map(({ref}) => ref)).to.deep.equal(['1', '2']);
		});
	});

	describe('joinDiagrams', function () {
		it('should have every node once', function () {
			const res = joinDiagrams(
				getGraphs(data).map((graph) => buildDiagram(graph)),
			);

			expect(res.nodes.map(({ref}) => ref)).to.deep.equal([
				'kc',
				'buf',
				'pacheco',
				'cook',
			]);
		});
	});

	describe('getSeries', function () {
		it('should share a color after the third type', function () {
			const types = ['a', 'b', 'c', 'd', 'e'];

			const res = types.map((type) => getSeries(types, type));

			expect(res).to.deep.equal(['1', '2', '3', 'other', 'other']);
		});
	});

	describe('readFeature', function () {
		it('should read from events', function () {
			const res = readFeature(data.sections['1'], 'cook', 'rush');

			expect(res).to.deep.equal([100]);
		});

		it('should prefer the value of the node', function () {
			const res = readFeature(
				{
					root: {
						ref: '__root__',
					},
					nodes: [
						{
							ref: 'a',
							features: {
								score: 1,
							},
						},
					],
					events: [
						{
							ref: 'e',
							connections: [
								{
									nodeRef: 'a',
									features: {
										score: 2,
									},
								},
							],
						},
					],
				},
				'a',
				'score',
			);

			expect(res).to.deep.equal([1]);
		});
	});

	describe('buildFeatureGrid', function () {
		it('should have a value for each interval', function () {
			const res = buildFeatureGrid(data, 'rush');

			expect(res).to.deep.equal({
				min: 80,
				max: 120,
				rows: [
					{
						ref: 'pacheco',
						type: 'player',
						values: [[80], [120]],
					},
					{
						ref: 'cook',
						type: 'player',
						values: [[100], []],
					},
				],
			});
			expect(getShade(res, [100])).to.equal(50);
			expect(getShade(res, [])).to.equal(null);
		});
	});

	describe('components', function () {
		it('should list types and features', function () {
			const res = [
				getTypes(getGraphs(data)),
				getFeatures(getGraphs(data)),
			];

			expect(res).to.deep.equal([['player', 'team'], ['rush']]);
		});

		it('should render', function () {
			const res = [
				renderToStaticMarkup(<GraphDiagram graph={data.sections['1']} />),
				renderToStaticMarkup(
					<IntervalDiagram
						data={data}
						interval="2"
						onInterval={nothing}
					/>,
				),
				renderToStaticMarkup(<FeatureTable data={data} feature="rush" />),
				renderToStaticMarkup(
					<NodeDetails graph={data.sections['1']} node="cook" />,
				),
			];

			expect(res[0].split('class="viz-node"').length - 1).to.equal(4);
			expect(res[1].includes('Week 2')).to.equal(true);
			expect(res[2].includes('--viz-shade:50%')).to.equal(true);
			expect(res[3].includes('rush')).to.equal(true);
		});
	});
});
