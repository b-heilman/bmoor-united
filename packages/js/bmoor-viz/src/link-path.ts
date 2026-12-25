import {getEdgePoint} from './geometry.ts';
import type {
	NodeLinkLink,
	NodeLinkNode,
	Position,
} from './node-link.interface.ts';

export type LinkShape = 'line' | 'curve';

export interface LinkPath {
	path: string;
	label: Position;
}

interface LinkSide {
	node: NodeLinkNode;
	position: Position;
	offset: number;
}

function drawLine(from: LinkSide, to: LinkSide): LinkPath {
	const start = getEdgePoint(from.position, from.node, to.position);
	const stop = getEdgePoint(to.position, to.node, from.position);

	return {
		path: `M ${start.x} ${start.y} L ${stop.x} ${stop.y}`,
		label: {
			x: (start.x + stop.x) / 2,
			y: (start.y + stop.y) / 2,
		},
	};
}

// leaves and enters on the sides, a card has its rows there
function drawCurve(
	from: LinkSide,
	to: LinkSide,
	turns: Position[],
): LinkPath {
	const y1 = from.position.y + from.offset;
	const y2 = to.position.y + to.offset;
	const fromHalf = from.node.width / 2;
	const toHalf = to.node.width / 2;

	let direction1 = 1;
	let direction2 = -1;
	if (to.position.x - toHalf >= from.position.x + fromHalf) {
		// it's to the right, so that's fine
	} else if (to.position.x + toHalf <= from.position.x - fromHalf) {
		direction1 = -1;
		direction2 = 1;
	} else {
		// above each other, or the same node.  Both on the right makes a loop
		direction2 = 1;
	}

	const x1 = from.position.x + fromHalf * direction1;
	const x2 = to.position.x + toHalf * direction2;
	const points = [{x: x1, y: y1}, ...turns, {x: x2, y: y2}];
	let path = `M ${x1} ${y1}`;
	let label: Position = null;

	for (let i = 1, c = points.length; i < c; i++) {
		const start = points[i - 1];
		const stop = points[i];
		const isPast = i % 2 === 0 && i < c - 1;

		if (isPast) {
			// turns come in pairs, one for each side of a column
			path += ` L ${stop.x} ${stop.y}`;
		} else {
			const bend = Math.max(40, Math.abs(stop.x - start.x) / 2);
			const c1 = start.x + bend * direction1;
			const c2 = stop.x + bend * direction2;

			path += ` C ${c1} ${start.y} ${c2} ${stop.y} ${stop.x} ${stop.y}`;

			if (!label) {
				// a quarter along, so the one going back has its label at the other end
				label = {
					x: (27 * start.x + 27 * c1 + 9 * c2 + stop.x) / 64,
					y: (54 * start.y + 10 * stop.y) / 64,
				};
			}
		}
	}

	return {
		path,
		label,
	};
}

export function drawLink(
	link: NodeLinkLink,
	from: NodeLinkNode,
	to: NodeLinkNode,
	fromPosition: Position,
	toPosition: Position,
	shape: LinkShape,
	turns: Position[] = [],
): LinkPath {
	const start = {
		node: from,
		position: fromPosition,
		offset: link.fromOffset || 0,
	};
	const stop = {
		node: to,
		position: toPosition,
		offset: link.toOffset || 0,
	};

	// a straight line to itself would be a dot
	if (shape === 'curve' || from.ref === to.ref) {
		return drawCurve(start, stop, turns);
	} else {
		return drawLine(start, stop);
	}
}
