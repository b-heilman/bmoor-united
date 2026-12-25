import type {
	NodeLinkLink,
	NodeLinkNode,
	Positions,
} from '../node-link.interface.ts';

export interface ForceSettings {
	distance?: number; // how long a link wants to be
	iterations?: number;
}

interface Body {
	x: number;
	y: number;
	moveX: number;
	moveY: number;
	width: number;
	height: number;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

// linked nodes pull at each other, all of them push each other away.  There's nothing random
// in here, the same graph always looks the same
export function layoutForce(
	nodes: NodeLinkNode[],
	links: NodeLinkLink[],
	settings: ForceSettings = {},
): Positions {
	const distance = settings.distance || 90;
	const count = nodes.length;
	// every node looks at every other one, so bigger graphs get fewer rounds
	const iterations =
		settings.iterations ||
		Math.max(30, Math.min(300, Math.round(3e7 / (count * count || 1))));

	const bodies: Body[] = nodes.map((node, i) => {
		const radius = distance * 0.6 * Math.sqrt(i + 0.5);

		return {
			x: radius * Math.cos(i * GOLDEN_ANGLE),
			y: radius * Math.sin(i * GOLDEN_ANGLE),
			moveX: 0,
			moveY: 0,
			width: node.width,
			height: node.height,
		};
	});
	const index = new Map(nodes.map((node, i) => [node.ref, bodies[i]]));

	for (let round = 0; round < iterations; round++) {
		// slows down until it stands still
		const heat = distance * 0.5 * (1 - round / iterations);

		for (const body of bodies) {
			body.moveX = -body.x * 0.02;
			body.moveY = -body.y * 0.02;
		}

		for (let i = 0; i < count; i++) {
			const a = bodies[i];

			for (let j = i + 1; j < count; j++) {
				const b = bodies[j];
				const dx = a.x - b.x || 0.01;
				const dy = a.y - b.y || 0.01;
				const squared = dx * dx + dy * dy;
				let push = (distance * distance) / squared;

				// labels shouldn't end up on top of each other
				if (
					Math.abs(dx) < (a.width + b.width) / 2 + 8 &&
					Math.abs(dy) < (a.height + b.height) / 2 + 8
				) {
					push += distance / Math.sqrt(squared);
				}

				a.moveX += dx * push;
				a.moveY += dy * push;
				b.moveX -= dx * push;
				b.moveY -= dy * push;
			}
		}

		for (const link of links) {
			const from = index.get(link.from);
			const to = index.get(link.to);

			if (from && to && from !== to) {
				const dx = to.x - from.x;
				const dy = to.y - from.y;
				const pull = Math.sqrt(dx * dx + dy * dy) / distance;

				from.moveX += dx * pull;
				from.moveY += dy * pull;
				to.moveX -= dx * pull;
				to.moveY -= dy * pull;
			}
		}

		for (const body of bodies) {
			const length = Math.sqrt(
				body.moveX * body.moveX + body.moveY * body.moveY,
			);

			if (length) {
				const step = Math.min(length, heat) / length;

				body.x += body.moveX * step;
				body.y += body.moveY * step;
			}
		}
	}

	return new Map(
		nodes.map((node, i) => [
			node.ref,
			{
				x: bodies[i].x,
				y: bodies[i].y,
			},
		]),
	);
}
