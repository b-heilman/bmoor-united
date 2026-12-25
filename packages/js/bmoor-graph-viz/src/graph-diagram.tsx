import {useMemo} from 'react';

import type {GraphJSON, NodeType} from '@bmoor/graph';
import {NodeLink, layoutForce} from '@bmoor/viz';
import type {Positions} from '@bmoor/viz';

import {buildDiagram, getSeries, getTypes} from './diagram.ts';
import type {GraphNode} from './diagram.ts';

export interface GraphDiagramProps {
	graph: GraphJSON;
	selected?: string;
	onSelect?: (ref: string) => void;
	showEvents?: boolean;
	// from outside when more than one graph has to line up
	positions?: Positions;
	types?: NodeType[];
}

export interface TypeLegendProps {
	types: NodeType[];
	showEvents?: boolean;
}

function drawNode(node: GraphNode, series: string) {
	const x = node.width / 2;
	let mark = null;

	if (node.kind === 'event') {
		mark = (
			<rect
				x={x - 5}
				y={5}
				width={10}
				height={10}
				transform={`rotate(45 ${x} 10)`}
			/>
		);
	} else {
		mark = <circle cx={x} cy={10} r={9} />;
	}

	return (
		<g className={`viz-graph-${node.kind} is-series-${series}`}>
			<rect
				className="viz-graph-hit"
				width={node.width}
				height={node.height}
			/>
			{mark}
			<text x={x} y={33} textAnchor="middle">
				{node.name}
			</text>
		</g>
	);
}

function getNodeLabel(node: GraphNode): string {
	if (node.kind === 'event') {
		return 'event ' + node.name;
	} else {
		return (node.type + ' ' + node.name).trim();
	}
}

export function TypeLegend({types, showEvents}: TypeLegendProps) {
	const named = types.slice(0, 3);

	return (
		<ul className="viz viz-legend">
			{named.map((type) => (
				<li key={type} className={'is-series-' + getSeries(types, type)}>
					{type}
				</li>
			))}
			{types.length > 3 && (
				<li className="is-series-other">{types.slice(3).join(', ')}</li>
			)}
			{showEvents && <li className="is-event">event</li>}
		</ul>
	);
}

export function GraphDiagram(props: GraphDiagramProps) {
	const {graph, showEvents} = props;
	const {nodes, links} = useMemo(
		() => buildDiagram(graph, {showEvents}),
		[graph, showEvents],
	);
	const ownPositions = useMemo(() => {
		if (props.positions) {
			return null;
		} else {
			return layoutForce(nodes, links);
		}
	}, [nodes, links, props.positions]);
	const types = props.types || getTypes([graph]);

	return (
		<div className="viz viz-graph">
			<TypeLegend types={types} showEvents={showEvents} />
			<NodeLink
				label="Graph"
				nodes={nodes}
				links={links}
				positions={props.positions || ownPositions}
				renderNode={(node) => drawNode(node, getSeries(types, node.type))}
				getNodeLabel={getNodeLabel}
				selected={props.selected}
				onSelect={props.onSelect}
			/>
		</div>
	);
}
