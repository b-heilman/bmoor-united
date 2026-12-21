# @bmoor/compute

Declare calculations over series of data (look back, average over a range, aggregate
across children), then run them with caching.

## Where it fits

Depends on `@bmoor/index` (ordered intervals) and `@bmoor/context`. It is the
calculation engine of the compute and graph family: `@bmoor/graph-compute` runs these
same calculations over a graph that changes over time.

The building blocks:

- `DatumOffset`: read features, optionally from an earlier interval (`offset: 1` is the
  one before).
- `DatumRange`: collect a value over the last `range` intervals and reduce it.
- `DatumCompute`: combine other calculations.
- `DatumAcross`: run a calculation on selected children and reduce the results.
- `DatumRanker`: rank a value across sibling nodes.
- `Executor`: runs a calculation against datums from an environment.

## Usage

```ts
import {DatumAcross, DatumCompute, DatumOffset, DatumRange, Executor, IntervalDatum, IntervalEnvironment, mean} from '@bmoor/compute';

function week(kc: number, buf: number) {
	return {
		nfl: {
			features: {},
			metadata: {type: 'league'},
			children: {
				kc: {features: {points: kc}, metadata: {type: 'team'}},
				buf: {features: {points: buf}, metadata: {type: 'team'}},
			},
		},
	};
}

const env = new IntervalEnvironment({
	factory: (interval) => (name, settings) => {
		if (settings) {
			return new IntervalDatum(name, settings);
		} else {
			return new IntervalDatum(name, {interval, metadata: {type: 'root'}, features: {}});
		}
	},
	content: {
		w1: week(20, 17),
		w2: week(30, 24),
		w3: week(25, 31),
	},
});

const executor = new Executor(env);

// a calculation's name is also its cache key, so don't reuse a feature's name
const points = new DatumOffset('get-points', {value: 'points'}, {offset: 0});
const lastWeek = new DatumOffset('last-week', {value: 'points'}, {offset: 1});

const average = new DatumRange('avg-points', {mean: points}, {range: 3, offset: 0, reducer: mean});
const change = new DatumCompute(
	'change',
	{now: points, before: lastWeek},
	{offset: 0, reducer: (args) => args.now.value - args.before.value},
);
const league = new DatumAcross(
	'league-avg',
	{mean: points},
	{offset: 0, select: {metadata: {type: 'team'}}, reducer: mean},
);

await executor.calculate([env.getDatum('kc', 'w3')], average); // [25]
await executor.calculate([env.getDatum('kc', 'w3')], change); // [-5]
await executor.calculate([env.getDatum('nfl', 'w3')], league); // [28]
```

The reducers `sum`, `mean`, `change` and `reduce` are exported too.
