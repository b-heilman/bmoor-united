# @bmoor/graph-viz

Look at graphs, and at how they change from one interval to the next.

## Where it fits

It builds on `@bmoor/viz` and takes plain json: `GraphJSON` from `@bmoor/graph`, or the
`GraphComputeJSON` that `dump()` of `@bmoor/graph-compute` gives you. From both it only
imports types. `apps/studio` uses it.

## Usage

```tsx
import {useState} from 'react';

import type {GraphComputeJSON} from '@bmoor/graph-compute';
import {FeatureTable, IntervalDiagram, NodeDetails} from '@bmoor/graph-viz';

import '@bmoor/viz/style.css';
import '@bmoor/graph-viz/style.css';

export function Season({data}: {data: GraphComputeJSON}) {
	const [interval, setInterval] = useState(data.intervals[0].ref);
	const [node, setNode] = useState<string>(null);

	return (
		<>
			<div style={{height: 480}}>
				<IntervalDiagram
					data={data}
					interval={interval}
					onInterval={setInterval}
					selected={node}
					onSelect={setNode}
				/>
			</div>
			{node && <NodeDetails graph={data.sections[interval]} node={node} />}
			<FeatureTable data={data} feature="rush" />
		</>
	);
}
```

## What's in it

| Export | What |
| --- | --- |
| `GraphDiagram` | one graph: parents are solid lines, edges dashed, `showEvents` adds the events |
| `IntervalDiagram` | the same for one interval at a time, nodes keep their place |
| `IntervalPicker` | only the slider |
| `FeatureTable` | one feature, nodes down and intervals across |
| `NodeDetails` | what a node has and what it's connected to |

- The first three types, by name, get a color of their own. The others share gray.
- `FeatureTable` shows a node's own value, or else the value from each of its events. It
  doesn't add those up.
