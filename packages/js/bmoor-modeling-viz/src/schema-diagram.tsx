import {useMemo} from 'react';

import type {SchemaJSON, SchemaReference} from '@bmoor/schema';
import {NodeLink, layoutLayers} from '@bmoor/viz';

import {HEADER_HEIGHT, ROW_HEIGHT, buildDiagram} from './diagram.ts';
import type {SchemaNode, SchemaRow} from './diagram.ts';

export interface SchemaDiagramProps {
	schemas: SchemaJSON[];
	selected?: SchemaReference;
	onSelect?: (ref: SchemaReference) => void;
}

function getNote(node: SchemaNode): string {
	if (node.isMissing) {
		return 'missing';
	} else if (node.isSynthetic) {
		return 'synthetic';
	} else {
		return '';
	}
}

function drawRow(node: SchemaNode, row: SchemaRow, i: number) {
	const y = HEADER_HEIGHT + (i + 0.5) * ROW_HEIGHT;
	let name = row.path;

	if (row.isRequired) {
		name += ' *';
	}

	return (
		<g key={row.ref} className={row.isPrimary ? 'is-primary' : undefined}>
			<text x={12} y={y} dominantBaseline="central">
				{name}
			</text>
			<text
				className="viz-schema-type"
				x={node.width - 12}
				y={y}
				dominantBaseline="central"
				textAnchor="end"
			>
				{row.type}
			</text>
		</g>
	);
}

function drawNode(node: SchemaNode) {
	const classes = ['viz-schema'];

	if (node.isMissing) {
		classes.push('is-missing');
	}

	return (
		<g className={classes.join(' ')}>
			<rect width={node.width} height={node.height} rx={6} />
			<line x1={0} x2={node.width} y1={HEADER_HEIGHT} y2={HEADER_HEIGHT} />
			<text
				className="viz-schema-name"
				x={12}
				y={HEADER_HEIGHT / 2}
				dominantBaseline="central"
			>
				{node.ref}
			</text>
			<text
				className="viz-schema-type"
				x={node.width - 12}
				y={HEADER_HEIGHT / 2}
				dominantBaseline="central"
				textAnchor="end"
			>
				{getNote(node)}
			</text>
			{node.rows.map((row, i) => drawRow(node, row, i))}
		</g>
	);
}

function getNodeLabel(node: SchemaNode): string {
	return `${node.ref}, ${node.rows.length} fields ${getNote(node)}`.trim();
}

export function SchemaDiagram(props: SchemaDiagramProps) {
	const {nodes, links} = useMemo(
		() => buildDiagram(props.schemas),
		[props.schemas],
	);
	const {positions, turns} = useMemo(
		() => layoutLayers(nodes, links, {columnGap: 140}),
		[nodes, links],
	);

	return (
		<NodeLink
			label="Schema diagram"
			linkShape="curve"
			nodes={nodes}
			links={links}
			positions={positions}
			turns={turns}
			renderNode={drawNode}
			getNodeLabel={getNodeLabel}
			selected={props.selected}
			onSelect={props.onSelect}
		/>
	);
}
