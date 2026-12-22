# @bmoor/graph-compute

Run `@bmoor/compute` calculations over a graph that changes over time: one
`@bmoor/graph` section per interval, such as one per week of a season.

## Where it fits

The top of the compute and graph family. It depends on `@bmoor/graph` (the structure of
each interval), `@bmoor/compute` (the calculations), `@bmoor/index` (interval order) and
`@bmoor/context`. `skunk_works/nfl_analysis` uses it to build features for its models.

## Usage

The loader works like `GraphLoader`, plus `generateInterval`, which says which interval
each row belongs to:

```ts
import {DatumOffset, DatumRange, mean} from '@bmoor/compute';
import {Context} from '@bmoor/context';
import {GraphCompute, GraphComputeLoader, GraphExecutor, Interval} from '@bmoor/graph-compute';

const ctx = new Context({});
const graph = new GraphCompute();

const loader = new GraphComputeLoader({
	generateInterval: (row) => new Interval(row.week, parseInt(row.week)),
});

loader.addNodeGenerator({
	type: 'team',
	ref: (row) => row.team,
});

loader.addNodeGenerator({
	type: 'player',
	ref: (row) => row.name,
	parentRef: (row) => row.team,
});

loader.addEventGenerator({
	ref: (row) => row.game,
	connections: [
		{
			nodeRef: (row) => row.name,
			features: ['rush'],
		},
	],
});

// the first row is the header
loader.loadDimensionalArray(ctx, graph, [
	['week', 'game', 'team', 'name', 'rush'],
	['1', 'g-1', 'kc', 'pacheco', 80],
	['2', 'g-2', 'kc', 'pacheco', 120],
	['3', 'g-3', 'kc', 'pacheco', 100],
]);

const executor = new GraphExecutor(graph);

const rush = new DatumOffset('get-rush', {value: 'rush'}, {offset: 0});
const rushAverage = new DatumRange('rush-avg-2', {mean: rush}, {range: 2, offset: 0, reducer: mean});

await executor.calculate([graph.getDatum('pacheco', graph.getInterval('3'))], rushAverage);
// [110], the average of weeks 2 and 3
```

Intervals sort by their `order` whatever order the rows load in, so make sure it sorts the
way time does: `20239` comes before `202310`, but so does `20241`.

Nodes can skip intervals, like a team on a bye. `range` and `offset` go back past the ones a
node isn't in, unless `strict` is set, then they throw.

A select can leave the datum's own interval. It starts from the same node there, and skips
intervals that don't have it:

```ts
const pacheco = graph.getDatum('pacheco', '3');

pacheco.select({interval: '1'}); // pacheco in week 1
pacheco.select({across: true}); // pacheco in every week
pacheco.select({across: true, root: true, type: 'team'}); // every team in every week
```
