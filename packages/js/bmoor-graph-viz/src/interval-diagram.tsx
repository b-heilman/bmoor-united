import {useId, useMemo} from 'react';

import type {
	GraphComputeJSON,
	IntervalReference,
} from '@bmoor/graph-compute';
import {Button, layoutForce} from '@bmoor/viz';

import {
	buildDiagram,
	getGraphs,
	getIntervals,
	getTypes,
	joinDiagrams,
} from './diagram.ts';
import {GraphDiagram} from './graph-diagram.tsx';

export interface IntervalPickerProps {
	data: GraphComputeJSON;
	interval: IntervalReference; // the first one if it isn't there
	onInterval: (ref: IntervalReference) => void;
}

export interface IntervalDiagramProps extends IntervalPickerProps {
	selected?: string;
	onSelect?: (ref: string) => void;
	showEvents?: boolean;
}

export function IntervalPicker(props: IntervalPickerProps) {
	const id = useId();
	const intervals = getIntervals(props.data);
	const refs = intervals.map(({ref}) => ref);
	const position = Math.max(0, refs.indexOf(props.interval));
	const current = intervals[position];

	if (!current) {
		return <p className="viz viz-empty">No intervals</p>;
	} else {
		return (
			<div className="viz viz-interval">
				<Button
					label="Previous interval"
					isDisabled={position === 0}
					onClick={() => props.onInterval(refs[position - 1])}
				>
					‹
				</Button>
				<label className="viz-hidden" htmlFor={id}>
					Interval
				</label>
				<input
					id={id}
					type="range"
					min={0}
					max={refs.length - 1}
					value={position}
					aria-valuetext={current.label}
					onChange={(event) =>
						props.onInterval(refs[Number(event.target.value)])
					}
				/>
				<Button
					label="Next interval"
					isDisabled={position === refs.length - 1}
					onClick={() => props.onInterval(refs[position + 1])}
				>
					›
				</Button>
				<output htmlFor={id}>
					{current.label} ({position + 1} of {refs.length})
				</output>
			</div>
		);
	}
}

// one interval at a time.  Nodes stay where they are, so what you see move is what changed
export function IntervalDiagram(props: IntervalDiagramProps) {
	const {data, showEvents} = props;
	const graphs = useMemo(() => getGraphs(data), [data]);
	const types = useMemo(() => getTypes(graphs), [graphs]);
	const positions = useMemo(() => {
		// events are only there once, with them in it everybody ends up in the middle
		const nodes = joinDiagrams(graphs.map((graph) => buildDiagram(graph)));
		const rtn = layoutForce(nodes.nodes, nodes.links, {distance: 110});

		for (const graph of graphs) {
			const diagram = buildDiagram(graph, {showEvents: true});

			for (const node of diagram.nodes) {
				if (node.kind === 'event') {
					const ends = diagram.links
						.filter((link) => link.from === node.ref)
						.map((link) => rtn.get(link.to))
						.filter((position) => position);

					// between the nodes it connects
					if (ends.length) {
						rtn.set(node.ref, {
							x: ends.reduce((agg, {x}) => agg + x, 0) / ends.length,
							y: ends.reduce((agg, {y}) => agg + y, 0) / ends.length,
						});
					}
				}
			}
		}

		return rtn;
	}, [graphs]);
	const intervals = getIntervals(data);
	const graph =
		data.sections[props.interval] ||
		(intervals.length ? data.sections[intervals[0].ref] : null);

	return (
		<div className="viz viz-interval-diagram">
			<IntervalPicker {...props} />
			{graph && (
				<GraphDiagram
					graph={graph}
					types={types}
					positions={positions}
					showEvents={showEvents}
					selected={props.selected}
					onSelect={props.onSelect}
				/>
			)}
		</div>
	);
}
