import type {
	FieldInfo,
	FieldReference,
	SchemaJSON,
	SchemaReference,
} from '@bmoor/schema';
import type {NodeLinkLink, NodeLinkNode} from '@bmoor/viz';

import {readStructure} from './structure.ts';

export interface SchemaRow {
	ref: FieldReference;
	path: string;
	type: string;
	isPrimary: boolean;
	isRequired: boolean;
}

export interface SchemaNode extends NodeLinkNode {
	rows: SchemaRow[];
	isMissing: boolean; // something points at it, but it isn't there
	isSynthetic: boolean;
}

export interface SchemaLinks {
	nodes: SchemaNode[];
	links: NodeLinkLink[];
}

export const HEADER_HEIGHT = 32;
export const ROW_HEIGHT = 22;

const CHARACTER_WIDTH = 7.2;

function getTypeName(info: FieldInfo, path: string): string {
	if (!info) {
		return '?';
	} else if (info.isMany || path.indexOf('[]') !== -1) {
		return info.type + '[]';
	} else {
		return info.type;
	}
}

function readRows(schema: SchemaJSON): SchemaRow[] {
	if ('info' in schema) {
		return readStructure(schema.structure).map(({ref, path}) => {
			const info = schema.info[ref];

			return {
				ref,
				path,
				type: getTypeName(info, path),
				isPrimary: !!info && !!info.primary,
				isRequired: !!info && info.need === 'required',
			};
		});
	} else {
		return schema.structure.map((field) => {
			let type = '';
			if ('source' in field) {
				type = field.source.schema + '.' + field.source.field;
			} else {
				type = field.method + '()';
			}

			return {
				ref: field.ref || field.path,
				path: field.path,
				type,
				isPrimary: false,
				isRequired: false,
			};
		});
	}
}

function makeNode(
	ref: SchemaReference,
	rows: SchemaRow[],
	flags: {isMissing?: boolean; isSynthetic?: boolean} = {},
): SchemaNode {
	const longest = rows.reduce(
		(agg, row) => Math.max(agg, row.path.length + row.type.length + 5),
		ref.length + 4,
	);

	return {
		ref,
		rows,
		width: Math.min(340, Math.max(160, longest * CHARACTER_WIDTH)),
		height: HEADER_HEIGHT + Math.max(1, rows.length) * ROW_HEIGHT + 6,
		isMissing: !!flags.isMissing,
		isSynthetic: !!flags.isSynthetic,
	};
}

// from the middle of the card to the middle of the field's row
function getRowOffset(node: SchemaNode, ref: FieldReference): number {
	for (let i = 0, c = node.rows.length; i < c; i++) {
		if (node.rows[i].ref === ref) {
			return HEADER_HEIGHT + (i + 0.5) * ROW_HEIGHT - node.height / 2;
		}
	}

	return HEADER_HEIGHT / 2 - node.height / 2;
}

// a card for each schema, with lines for relationships.  Dashed ones are a truth or the
// source of a synthetic field, no data gets joined there
export function buildDiagram(schemas: SchemaJSON[]): SchemaLinks {
	const index = new Map<SchemaReference, SchemaNode>();
	const links: NodeLinkLink[] = [];

	for (const schema of schemas) {
		index.set(
			schema.reference,
			makeNode(schema.reference, readRows(schema), {
				isSynthetic: !('info' in schema),
			}),
		);
	}

	function getNode(ref: SchemaReference): SchemaNode {
		let node = index.get(ref);

		if (!node) {
			node = makeNode(ref, [], {
				isMissing: true,
			});
			index.set(ref, node);
		}

		return node;
	}

	function addSource(
		schema: SchemaReference,
		ref: FieldReference,
		source: {schema: SchemaReference; field: FieldReference},
	) {
		links.push({
			ref: `source:${schema}:${ref}:${source.schema}:${source.field}`,
			from: schema,
			to: source.schema,
			isDashed: true,
			fromOffset: getRowOffset(getNode(schema), ref),
			toOffset: getRowOffset(getNode(source.schema), source.field),
		});
	}

	for (const schema of schemas) {
		const node = getNode(schema.reference);

		if ('info' in schema) {
			for (const relationship of schema.relationships || []) {
				// still being filled in
				if (relationship.other) {
					links.push({
						ref: `relationship:${schema.reference}:${relationship.reference}`,
						from: schema.reference,
						to: relationship.other,
						label: relationship.reference,
						end: relationship.type === 'toMany' ? 'many' : 'arrow',
						fromOffset: getRowOffset(node, relationship.fields[0]),
						toOffset: getRowOffset(
							getNode(relationship.other),
							relationship.otherFields[0],
						),
					});
				}
			}

			for (const {ref} of node.rows) {
				const info = schema.info[ref];

				if (info && info.truth) {
					addSource(schema.reference, ref, info.truth);
				}
			}
		} else {
			for (const field of schema.structure) {
				const ref = field.ref || field.path;

				if ('source' in field) {
					addSource(schema.reference, ref, field.source);
				} else {
					for (const arg of field.arguments) {
						if (typeof arg === 'object' && arg !== null) {
							addSource(schema.reference, ref, arg);
						}
					}
				}
			}
		}
	}

	return {
		nodes: Array.from(index.values()),
		links,
	};
}
