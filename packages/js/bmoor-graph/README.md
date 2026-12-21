# @bmoor/graph

Graphs of entities: nodes with parents, children, typed edges and features, plus events
that connect nodes. A loader builds the graph from flat rows.

## Where it fits

Depends on `@bmoor/compute` (graph datums can be calculated on), `@bmoor/context` and
`@bmoor/object`. `@bmoor/graph-compute` adds time to it, with one graph per interval.

## Usage

Describe how each row becomes nodes and events, then load the rows:

```ts
import {Context} from '@bmoor/context';
import {Graph, GraphDatum, GraphLoader} from '@bmoor/graph';

const ctx = new Context({});
const graph = new Graph((node) => new GraphDatum(node, graph));
const loader = new GraphLoader({});

loader.addNodeGenerator({
	type: 'team',
	ref: (row) => row.team,
	edges: {
		opponent: (row) => [row.team === row.home ? row.away : row.home],
	},
});

loader.addNodeGenerator({
	type: 'player',
	ref: (row) => row.name,
	parentRef: (row) => row.team,
	metadata: {
		position: (row) => row.position,
	},
});

loader.addEventGenerator({
	ref: (row) => row.game,
	connections: [
		{
			nodeRef: (row) => row.name,
			features: ['yards'],
		},
	],
});

loader.loadJSON(ctx, graph, [
	{game: 'kc-buf', home: 'kc', away: 'buf', team: 'kc', name: 'mahomes', position: 'qb', yards: 300},
	{game: 'kc-buf', home: 'kc', away: 'buf', team: 'buf', name: 'allen', position: 'qb', yards: 280},
]);

graph.getNode('mahomes').parent.ref; // 'kc'
graph.getNode('kc').hasEdge('opponent', graph.getNode('buf')); // true

graph.select(null, {type: 'player'}).map((datum) => datum.node.ref); // ['mahomes', 'allen']
graph.getEventFeatures('mahomes'); // [{eventFeatures: {}, nodeFeatures: {yards: 300}}]
```

`dump(graph)` serializes a graph to JSON, and `load(ctx, json, factory)` rebuilds it.
