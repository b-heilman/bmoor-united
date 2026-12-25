import type {
	NodeLinkLink,
	NodeLinkNode,
	NodeReference,
	Position,
	Positions,
	Turns,
} from '../node-link.interface.ts';

export interface LayersSettings {
	columnGap?: number;
	rowGap?: number;
}

export interface LayersResult {
	positions: Positions;
	turns: Turns;
}

type Neighbors = Map<NodeReference, NodeReference[]>;

function addNeighbor(
	neighbors: Neighbors,
	from: NodeReference,
	to: NodeReference,
) {
	let list = neighbors.get(from);

	if (!list) {
		list = [];
		neighbors.set(from, list);
	}

	list.push(to);
}

// links that would close a loop are left out, or the columns would never end
function dropLoops(nodes: NodeLinkNode[], outgoing: Neighbors): Neighbors {
	const rtn: Neighbors = new Map();
	const done = new Set<NodeReference>();
	const active = new Set<NodeReference>();

	function visit(ref: NodeReference) {
		active.add(ref);

		for (const next of outgoing.get(ref) || []) {
			if (!active.has(next)) {
				addNeighbor(rtn, ref, next);

				if (!done.has(next)) {
					visit(next);
				}
			}
		}

		active.delete(ref);
		done.add(ref);
	}

	for (const node of nodes) {
		if (!done.has(node.ref)) {
			visit(node.ref);
		}
	}

	return rtn;
}

function assignColumns(
	nodes: NodeLinkNode[],
	outgoing: Neighbors,
): Map<NodeReference, number> {
	const rtn = new Map<NodeReference, number>();
	const waiting = new Map<NodeReference, number>();

	for (const targets of outgoing.values()) {
		for (const target of targets) {
			waiting.set(target, (waiting.get(target) || 0) + 1);
		}
	}

	const queue: NodeReference[] = [];
	for (const node of nodes) {
		if (!waiting.get(node.ref)) {
			rtn.set(node.ref, 0);
			queue.push(node.ref);
		}
	}

	// one to the right of the last thing pointing at it
	for (const ref of queue) {
		for (const next of outgoing.get(ref) || []) {
			rtn.set(next, Math.max(rtn.get(next) || 0, rtn.get(ref) + 1));
			waiting.set(next, waiting.get(next) - 1);

			if (!waiting.get(next)) {
				queue.push(next);
			}
		}
	}

	return rtn;
}

// closer to what they're linked to means fewer lines crossing
function sortColumn(
	column: NodeLinkNode[],
	beside: NodeLinkNode[],
	neighbors: Neighbors,
): NodeLinkNode[] {
	const order = new Map(beside.map((node, i) => [node.ref, i]));
	const weights = new Map<NodeReference, number>();

	column.forEach((node, i) => {
		const spots = (neighbors.get(node.ref) || [])
			.filter((ref) => order.has(ref))
			.map((ref) => order.get(ref));

		if (spots.length) {
			weights.set(
				node.ref,
				spots.reduce((agg, v) => agg + v, 0) / spots.length,
			);
		} else {
			weights.set(node.ref, i);
		}
	});

	return column
		.slice(0)
		.sort((a, b) => weights.get(a.ref) - weights.get(b.ref));
}

// columns from left to right, for things that point at each other.  What isn't linked to
// anything goes in rows underneath
export function layoutLayers(
	nodes: NodeLinkNode[],
	links: NodeLinkLink[],
	settings: LayersSettings = {},
): LayersResult {
	const columnGap = settings.columnGap || 96;
	const rowGap = settings.rowGap || 32;
	const positions: Positions = new Map();
	const turns: Turns = new Map();
	const spots = new Map<NodeReference, Position[]>();
	const known = new Set(nodes.map((node) => node.ref));
	const outgoing: Neighbors = new Map();
	const neighbors: Neighbors = new Map();

	for (const {from, to} of links) {
		if (from !== to && known.has(from) && known.has(to)) {
			addNeighbor(outgoing, from, to);
			addNeighbor(neighbors, from, to);
			addNeighbor(neighbors, to, from);
		}
	}

	const linked = nodes.filter((node) => neighbors.has(node.ref));
	const alone = nodes.filter((node) => !neighbors.has(node.ref));
	const places = assignColumns(linked, dropLoops(linked, outgoing));

	const columns: NodeLinkNode[][] = [];
	for (const node of linked) {
		const place = places.get(node.ref);

		if (!columns[place]) {
			columns[place] = [];
		}

		columns[place].push(node);
	}

	// a link that skips columns gets an empty spot in each, or it'd run behind the nodes
	const skips = new Map<string, NodeReference[]>();
	for (const link of links) {
		if (places.has(link.from) && places.has(link.to)) {
			const start = Math.min(places.get(link.from), places.get(link.to));
			const stop = Math.max(places.get(link.from), places.get(link.to));

			let previous = link.from;
			let last = link.to;
			if (places.get(link.from) !== start) {
				previous = link.to;
				last = link.from;
			}

			const refs: NodeReference[] = [];
			for (let i = start + 1; i < stop; i++) {
				const ref = JSON.stringify([link.ref, i]);

				columns[i].push({
					ref,
					width: 0,
					height: rowGap,
				});
				addNeighbor(neighbors, previous, ref);
				addNeighbor(neighbors, ref, previous);
				previous = ref;
				refs.push(ref);
			}

			if (refs.length) {
				skips.set(link.ref, refs);
				addNeighbor(neighbors, previous, last);
				addNeighbor(neighbors, last, previous);
			}
		}
	}

	for (let pass = 0; pass < 4; pass++) {
		for (let i = 1, c = columns.length; i < c; i++) {
			columns[i] = sortColumn(columns[i], columns[i - 1], neighbors);
		}

		for (let i = columns.length - 2; i >= 0; i--) {
			columns[i] = sortColumn(columns[i], columns[i + 1], neighbors);
		}
	}

	let x = 0;
	let bottom = 0;
	for (const column of columns) {
		const width = Math.max(...column.map((node) => node.width));
		const height = column.reduce(
			(agg, node) => agg + node.height + rowGap,
			-rowGap,
		);

		let y = -height / 2;
		for (const node of column) {
			const middle = y + node.height / 2;

			if (known.has(node.ref)) {
				positions.set(node.ref, {
					x: x + width / 2,
					y: middle,
				});
			} else {
				// straight past the whole column
				spots.set(node.ref, [
					{
						x,
						y: middle,
					},
					{
						x: x + width,
						y: middle,
					},
				]);
			}

			y += node.height + rowGap;
		}

		bottom = Math.max(bottom, height / 2);
		x += width + columnGap;
	}

	for (const link of links) {
		if (skips.has(link.ref)) {
			const list = skips.get(link.ref).flatMap((ref) => spots.get(ref));

			if (places.get(link.from) > places.get(link.to)) {
				list.reverse();
			}

			turns.set(link.ref, list);
		}
	}

	const total = Math.max(x - columnGap, 900);
	let left = 0;
	let top = columns.length ? bottom + rowGap * 2 : 0;
	let tallest = 0;
	for (const node of alone) {
		if (left && left + node.width > total) {
			left = 0;
			top += tallest + rowGap;
			tallest = 0;
		}

		positions.set(node.ref, {
			x: left + node.width / 2,
			y: top + node.height / 2,
		});

		left += node.width + rowGap;
		tallest = Math.max(tallest, node.height);
	}

	return {
		positions,
		turns,
	};
}
