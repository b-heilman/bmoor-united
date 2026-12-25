import type {
	EventReference,
	FeatureReference,
	FeatureValue,
	FeatureValues,
	GraphJSON,
	NodeJSON,
	NodeReference,
	NodeType,
} from '@bmoor/graph';
import type {GraphComputeJSON} from '@bmoor/graph-compute';
import type {NodeLinkLink, NodeLinkNode} from '@bmoor/viz';

export interface GraphNode extends NodeLinkNode {
	kind: 'node' | 'event';
	name: string;
	type: NodeType; // null for an event
}

export interface GraphDiagramSettings {
	showEvents?: boolean;
}

export interface GraphLinks {
	nodes: GraphNode[];
	links: NodeLinkLink[];
}

export interface NodeSummary {
	node: NodeJSON;
	children: NodeReference[];
	events: {
		ref: EventReference;
		features: FeatureValues;
	}[];
}

const CHARACTER_WIDTH = 6.5;

// a node and an event can have the same reference
export function getEventRef(ref: EventReference): string {
	return 'event:' + ref;
}

function makeNode(
	ref: string,
	name: string,
	kind: GraphNode['kind'],
	type: NodeType,
): GraphNode {
	return {
		ref,
		name,
		kind,
		type,
		width: Math.max(24, name.length * CHARACTER_WIDTH),
		height: 40,
	};
}

export function buildDiagram(
	graph: GraphJSON,
	settings: GraphDiagramSettings = {},
): GraphLinks {
	const nodes: GraphNode[] = [];
	const links: NodeLinkLink[] = [];
	const edges = new Map<string, NodeLinkLink>();

	for (const node of graph.nodes) {
		nodes.push(makeNode(node.ref, node.ref, 'node', node.type || ''));

		if (node.parentRef) {
			links.push({
				ref: 'parent:' + node.ref,
				from: node.ref,
				to: node.parentRef,
				end: 'none',
			});
		}

		for (const [label, refs] of Object.entries(node.edges || {})) {
			for (const ref of refs) {
				const back = edges.get(JSON.stringify([label, ref, node.ref]));

				if (back) {
					// both ways is one line without an arrow
					back.end = 'none';
				} else {
					const key = JSON.stringify([label, node.ref, ref]);

					edges.set(key, {
						ref: 'edge:' + key,
						from: node.ref,
						to: ref,
						label,
						isDashed: true,
						end: 'arrow',
					});
				}
			}
		}
	}

	links.push(...edges.values());

	if (settings.showEvents) {
		for (const event of graph.events) {
			const ref = getEventRef(event.ref);

			nodes.push(makeNode(ref, event.ref, 'event', null));

			for (const {nodeRef} of event.connections) {
				links.push({
					ref: `connection:${event.ref}:${nodeRef}`,
					from: ref,
					to: nodeRef,
					end: 'none',
				});
			}
		}
	}

	return {
		nodes,
		links,
	};
}

// intervals in the order they happened
export function getIntervals(
	data: GraphComputeJSON,
): GraphComputeJSON['intervals'] {
	return data.intervals.slice(0).sort((a, b) => a.order - b.order);
}

export function getGraphs(data: GraphComputeJSON): GraphJSON[] {
	return getIntervals(data)
		.filter(({ref}) => ref in data.sections)
		.map(({ref}) => data.sections[ref]);
}

// everything that was ever there, so a layout can keep it in the same place all along
export function joinDiagrams(diagrams: GraphLinks[]): GraphLinks {
	const nodes = new Map<string, GraphNode>();
	const links = new Map<string, NodeLinkLink>();

	for (const diagram of diagrams) {
		for (const node of diagram.nodes) {
			if (!nodes.has(node.ref)) {
				nodes.set(node.ref, node);
			}
		}

		for (const link of diagram.links) {
			links.set(link.from + ' ' + link.to, link);
		}
	}

	return {
		nodes: Array.from(nodes.values()),
		links: Array.from(links.values()),
	};
}

// sorted, so a type has the same color whatever is on screen
export function getTypes(graphs: GraphJSON[]): NodeType[] {
	const rtn = new Set<NodeType>();

	for (const graph of graphs) {
		for (const node of graph.nodes) {
			if (node.type) {
				rtn.add(node.type);
			}
		}
	}

	return Array.from(rtn).sort();
}

// only three colors are easy to tell apart anywhere on a canvas, the others share one
export function getSeries(types: NodeType[], type: NodeType): string {
	const position = types.indexOf(type);

	if (position !== -1 && position < 3) {
		return String(position + 1);
	} else {
		return 'other';
	}
}

export function getFeatures(graphs: GraphJSON[]): FeatureReference[] {
	const rtn = new Set<FeatureReference>();

	for (const graph of graphs) {
		for (const node of graph.nodes) {
			for (const ref of Object.keys(node.features || {})) {
				rtn.add(ref);
			}
		}

		for (const event of graph.events) {
			for (const {features} of event.connections) {
				for (const ref of Object.keys(features || {})) {
					rtn.add(ref);
				}
			}
		}
	}

	return Array.from(rtn).sort();
}

export function summarizeNode(
	graph: GraphJSON,
	ref: NodeReference,
): NodeSummary {
	let node: NodeJSON = null;
	const children: NodeReference[] = [];
	const events: NodeSummary['events'] = [];

	for (const other of graph.nodes) {
		if (other.ref === ref) {
			node = other;
		}

		if (other.parentRef === ref) {
			children.push(other.ref);
		}
	}

	if (node) {
		for (const event of graph.events) {
			for (const {nodeRef, features} of event.connections) {
				if (nodeRef === ref) {
					events.push({
						ref: event.ref,
						features: features || {},
					});
				}
			}
		}

		return {
			node,
			children,
			events,
		};
	} else {
		return null;
	}
}

// the node's own value, or what it did in each of its events.  Those aren't added up, I
// can't know if that makes sense for a feature
export function readFeature(
	graph: GraphJSON,
	ref: NodeReference,
	feature: FeatureReference,
): FeatureValue[] {
	const summary = summarizeNode(graph, ref);

	if (!summary) {
		return [];
	} else if (summary.node.features && feature in summary.node.features) {
		return [summary.node.features[feature]];
	} else {
		return summary.events
			.filter(({features}) => feature in features)
			.map(({features}) => features[feature]);
	}
}

export interface FeatureRow {
	ref: NodeReference;
	type: NodeType;
	values: FeatureValue[][]; // for each interval
}

export interface FeatureGrid {
	rows: FeatureRow[];
	min: number;
	max: number;
}

// a feature over time, for every node that ever had it
export function buildFeatureGrid(
	data: GraphComputeJSON,
	feature: FeatureReference,
	type?: NodeType,
): FeatureGrid {
	const graphs = getGraphs(data);
	const nodes = new Map<NodeReference, NodeType>();
	const rows: FeatureRow[] = [];
	const numbers: number[] = [];

	for (const graph of graphs) {
		for (const node of graph.nodes) {
			if (!type || node.type === type) {
				nodes.set(node.ref, node.type);
			}
		}
	}

	for (const [ref, nodeType] of nodes) {
		const values = graphs.map((graph) => readFeature(graph, ref, feature));

		if (values.some((list) => list.length)) {
			rows.push({
				ref,
				type: nodeType,
				values,
			});

			for (const value of values.flat()) {
				if (typeof value === 'number') {
					numbers.push(value);
				}
			}
		}
	}

	return {
		rows,
		min: numbers.reduce((agg, v) => Math.min(agg, v), Infinity),
		max: numbers.reduce((agg, v) => Math.max(agg, v), -Infinity),
	};
}

// how far along the scale a cell is in percent, only when it's one number
export function getShade(
	grid: FeatureGrid,
	values: FeatureValue[],
): number {
	const value = values[0];

	if (values.length !== 1 || typeof value !== 'number') {
		return null;
	} else if (grid.max === grid.min) {
		return 50;
	} else {
		return Math.round(((value - grid.min) / (grid.max - grid.min)) * 100);
	}
}

export function formatValue(value: FeatureValue): string {
	if (typeof value === 'number') {
		// more digits than this is noise from calculating
		return String(Math.round(value * 1000) / 1000);
	} else {
		return String(value);
	}
}
