import type {FeatureValues, GraphJSON} from '@bmoor/graph';

import {formatValue, summarizeNode} from './diagram.ts';

export interface NodeDetailsProps {
	graph: GraphJSON;
	node: string;
	onSelect?: (ref: string) => void;
}

function Values(props: {values: FeatureValues | Record<string, string>}) {
	return (
		<dl>
			{Object.entries(props.values).map(([name, value]) => (
				<div key={name}>
					<dt>{name}</dt>
					<dd>{formatValue(value)}</dd>
				</div>
			))}
		</dl>
	);
}

function Refs(props: {refs: string[]; onSelect?: (ref: string) => void}) {
	return (
		<ul>
			{props.refs.map((ref) => (
				<li key={ref}>
					{props.onSelect ? (
						<button type="button" onClick={() => props.onSelect(ref)}>
							{ref}
						</button>
					) : (
						ref
					)}
				</li>
			))}
		</ul>
	);
}

export function NodeDetails(props: NodeDetailsProps) {
	const summary = summarizeNode(props.graph, props.node);

	if (!summary) {
		return (
			<p className="viz viz-empty">{props.node} isn&apos;t in this one</p>
		);
	} else {
		const {node, children, events} = summary;

		return (
			<div className="viz viz-node-details">
				<h3>{node.ref}</h3>
				{node.type && <p>{node.type}</p>}
				{node.metadata && <Values values={node.metadata} />}
				{node.features && (
					<>
						<h4>Features</h4>
						<Values values={node.features} />
					</>
				)}
				{node.parentRef && (
					<>
						<h4>Parent</h4>
						<Refs refs={[node.parentRef]} onSelect={props.onSelect} />
					</>
				)}
				{children.length > 0 && (
					<>
						<h4>Children</h4>
						<Refs refs={children} onSelect={props.onSelect} />
					</>
				)}
				{Object.entries(node.edges || {}).map(([label, refs]) => (
					<div key={label}>
						<h4>{label}</h4>
						<Refs refs={refs} onSelect={props.onSelect} />
					</div>
				))}
				{events.map((event) => (
					<div key={event.ref}>
						<h4>Event {event.ref}</h4>
						<Values values={event.features} />
					</div>
				))}
			</div>
		);
	}
}
