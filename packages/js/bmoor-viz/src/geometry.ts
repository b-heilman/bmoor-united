import type {
	Bounds,
	NodeLinkNode,
	NodeSize,
	Position,
	Positions,
	Viewport,
} from './node-link.interface.ts';

export const MIN_SCALE = 0.1;
export const MAX_SCALE = 3;

export function getBounds(
	nodes: NodeLinkNode[],
	positions: Positions,
): Bounds {
	let rtn: Bounds = null;

	for (const node of nodes) {
		const position = positions.get(node.ref);

		if (position) {
			const box = {
				left: position.x - node.width / 2,
				top: position.y - node.height / 2,
				right: position.x + node.width / 2,
				bottom: position.y + node.height / 2,
			};

			if (rtn) {
				rtn = {
					left: Math.min(rtn.left, box.left),
					top: Math.min(rtn.top, box.top),
					right: Math.max(rtn.right, box.right),
					bottom: Math.max(rtn.bottom, box.bottom),
				};
			} else {
				rtn = box;
			}
		}
	}

	return rtn;
}

export function limitScale(scale: number): number {
	return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

// everything in view and centered, but a small graph doesn't get blown up
export function fitBounds(
	bounds: Bounds,
	size: NodeSize,
	padding = 32,
): Viewport {
	if (!bounds || !size.width || !size.height) {
		return {
			x: 0,
			y: 0,
			scale: 1,
		};
	} else {
		const width = Math.max(1, bounds.right - bounds.left);
		const height = Math.max(1, bounds.bottom - bounds.top);
		const scale = limitScale(
			Math.min(
				1,
				(size.width - padding * 2) / width,
				(size.height - padding * 2) / height,
			),
		);

		return {
			x: size.width / 2 - ((bounds.left + bounds.right) / 2) * scale,
			y: size.height / 2 - ((bounds.top + bounds.bottom) / 2) * scale,
			scale,
		};
	}
}

// what's under the pointer stays under the pointer
export function zoomAt(
	view: Viewport,
	point: Position,
	factor: number,
): Viewport {
	const scale = limitScale(view.scale * factor);
	const ratio = scale / view.scale;

	return {
		x: point.x - (point.x - view.x) * ratio,
		y: point.y - (point.y - view.y) * ratio,
		scale,
	};
}

// where a line from the middle of a node to a target leaves its box
export function getEdgePoint(
	position: Position,
	size: NodeSize,
	target: Position,
): Position {
	const dx = target.x - position.x;
	const dy = target.y - position.y;

	if (!dx && !dy) {
		return position;
	} else {
		const ratio = Math.min(
			dx ? size.width / 2 / Math.abs(dx) : Infinity,
			dy ? size.height / 2 / Math.abs(dy) : Infinity,
		);

		return {
			x: position.x + dx * ratio,
			y: position.y + dy * ratio,
		};
	}
}
