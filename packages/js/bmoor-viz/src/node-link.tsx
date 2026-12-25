import type {KeyboardEvent, PointerEvent, ReactNode} from 'react';
import {useEffect, useId, useMemo, useRef, useState} from 'react';

import {fitBounds, getBounds, zoomAt} from './geometry.ts';
import {drawLink} from './link-path.ts';
import type {LinkShape} from './link-path.ts';
import type {
	NodeLinkLink,
	NodeLinkNode,
	NodeReference,
	NodeSize,
	Position,
	Positions,
	Turns,
	Viewport,
} from './node-link.interface.ts';

export interface NodeLinkProps<NodeT extends NodeLinkNode> {
	label: string; // what a screen reader calls it
	nodes: NodeT[];
	links: NodeLinkLink[];
	positions: Positions;
	turns?: Turns; // only for curves
	// svg, 0,0 is the top left of the node
	renderNode: (node: NodeT, isSelected: boolean) => ReactNode;
	getNodeLabel?: (node: NodeT) => string;
	selected?: NodeReference;
	onSelect?: (ref: NodeReference) => void; // null when the selection is cleared
	linkShape?: LinkShape;
}

interface Drag {
	node: NodeReference;
	start: Position; // on the screen
	origin: Position; // of the node or the view
	hasMoved: boolean;
}

// a click always wiggles a little
const CLICK_DISTANCE = 4;

// pan with a drag or by scrolling, zoom with a pinch or ctrl + scroll
export function NodeLink<NodeT extends NodeLinkNode>({
	label,
	nodes,
	links,
	positions,
	turns,
	renderNode,
	getNodeLabel,
	selected,
	onSelect,
	linkShape,
}: NodeLinkProps<NodeT>) {
	const markers = useId();
	const svgRef = useRef<SVGSVGElement>(null);
	const dragRef = useRef<Drag>(null);
	const [size, setSize] = useState<NodeSize>({width: 0, height: 0});
	const [hovered, setHovered] = useState<NodeReference>(null);
	const [moved, setMoved] = useState<Positions>(new Map());
	// null follows the content, until somebody moves the view
	const [ownView, setOwnView] = useState<Viewport>(null);

	const placed = useMemo(() => {
		const rtn: Positions = new Map(positions);

		for (const [ref, position] of moved) {
			if (rtn.has(ref)) {
				rtn.set(ref, position);
			}
		}

		return rtn;
	}, [positions, moved]);
	const index = useMemo(
		() => new Map(nodes.map((node) => [node.ref, node])),
		[nodes],
	);
	const fitted = useMemo(
		() => fitBounds(getBounds(nodes, positions), size),
		[nodes, positions, size],
	);
	const view = ownView || fitted;

	useEffect(() => {
		const svg = svgRef.current;
		const observer = new ResizeObserver(() => {
			setSize({
				width: svg.clientWidth,
				height: svg.clientHeight,
			});
		});

		observer.observe(svg);

		return () => observer.disconnect();
	}, []);

	// react's own wheel handler can't stop the page from scrolling
	useEffect(() => {
		const svg = svgRef.current;

		function onWheel(event: WheelEvent) {
			event.preventDefault();

			const box = svg.getBoundingClientRect();

			setOwnView((current) => {
				const from = current || fitted;

				if (event.ctrlKey || event.metaKey) {
					return zoomAt(
						from,
						{
							x: event.clientX - box.left,
							y: event.clientY - box.top,
						},
						Math.exp(-event.deltaY * 0.01),
					);
				} else {
					return {
						x: from.x - event.deltaX,
						y: from.y - event.deltaY,
						scale: from.scale,
					};
				}
			});
		}

		svg.addEventListener('wheel', onWheel, {passive: false});

		return () => svg.removeEventListener('wheel', onWheel);
	}, [fitted]);

	function select(ref: NodeReference) {
		if (onSelect) {
			onSelect(ref);
		}
	}

	function zoom(factor: number) {
		setOwnView(
			zoomAt(view, {x: size.width / 2, y: size.height / 2}, factor),
		);
	}

	function fit() {
		setOwnView(fitBounds(getBounds(nodes, placed), size));
	}

	function startDrag(event: PointerEvent, node: NodeReference) {
		if (event.button === 0) {
			event.stopPropagation();
			svgRef.current.setPointerCapture(event.pointerId);

			let origin: Position = view;
			if (node) {
				origin = placed.get(node);
			}

			dragRef.current = {
				node,
				start: {
					x: event.clientX,
					y: event.clientY,
				},
				origin,
				hasMoved: false,
			};
		}
	}

	function onDrag(event: PointerEvent) {
		const drag = dragRef.current;

		if (drag) {
			const dx = event.clientX - drag.start.x;
			const dy = event.clientY - drag.start.y;

			if (Math.abs(dx) + Math.abs(dy) > CLICK_DISTANCE) {
				drag.hasMoved = true;
			}

			if (drag.hasMoved && drag.node) {
				setMoved(
					new Map(moved).set(drag.node, {
						x: drag.origin.x + dx / view.scale,
						y: drag.origin.y + dy / view.scale,
					}),
				);
				// or it'd rescale while you drag
				setOwnView(view);
			} else if (drag.hasMoved) {
				setOwnView({
					x: drag.origin.x + dx,
					y: drag.origin.y + dy,
					scale: view.scale,
				});
			}
		}
	}

	function stopDrag() {
		const drag = dragRef.current;

		if (drag && !drag.hasMoved) {
			select(drag.node);
		}

		dragRef.current = null;
	}

	function onKeyDown(event: KeyboardEvent, ref: NodeReference) {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			select(ref);
		} else if (event.key === 'Escape') {
			select(null);
		}
	}

	// they're not worth much once somebody moves one of the ends
	function getTurns(link: NodeLinkLink): Position[] {
		if (
			turns &&
			turns.has(link.ref) &&
			!moved.has(link.from) &&
			!moved.has(link.to)
		) {
			return turns.get(link.ref);
		} else {
			return [];
		}
	}

	const active = hovered || selected;
	const drawn = links.filter(
		(link) =>
			index.has(link.from) &&
			index.has(link.to) &&
			placed.has(link.from) &&
			placed.has(link.to),
	);

	return (
		<div className="viz viz-canvas">
			<svg
				ref={svgRef}
				role="group"
				aria-label={label}
				onPointerDown={(event) => startDrag(event, null)}
				onPointerMove={onDrag}
				onPointerUp={stopDrag}
				onPointerCancel={() => {
					dragRef.current = null;
				}}
			>
				<defs>
					<marker
						id={markers + 'arrow'}
						viewBox="0 0 10 10"
						refX="9"
						refY="5"
						markerWidth="8"
						markerHeight="8"
						orient="auto"
					>
						<path className="viz-marker" d="M 1 1 L 9 5 L 1 9" />
					</marker>
					<marker
						id={markers + 'many'}
						viewBox="0 0 12 12"
						refX="11"
						refY="6"
						markerWidth="12"
						markerHeight="12"
						orient="auto"
					>
						<path
							className="viz-marker"
							d="M 11 1 L 1 6 L 11 11 M 1 6 L 11 6"
						/>
					</marker>
				</defs>
				<g
					transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}
				>
					{drawn.map((link) => {
						const {path, label} = drawLink(
							link,
							index.get(link.from),
							index.get(link.to),
							placed.get(link.from),
							placed.get(link.to),
							linkShape || 'line',
							getTurns(link),
						);
						const end = link.end || 'arrow';
						const classes = ['viz-link'];

						if (link.isDashed) {
							classes.push('is-dashed');
						}

						if (active && (link.from === active || link.to === active)) {
							classes.push('is-active');
						}

						return (
							<g key={link.ref} className={classes.join(' ')}>
								<path
									d={path}
									markerEnd={
										end === 'none' ? undefined : `url(#${markers}${end})`
									}
								/>
								{link.label && (
									<text x={label.x} y={label.y - 4}>
										{link.label}
									</text>
								)}
							</g>
						);
					})}
					{nodes
						.filter((node) => placed.has(node.ref))
						.map((node) => {
							const {x, y} = placed.get(node.ref);
							const isSelected = node.ref === selected;

							return (
								<g
									key={node.ref}
									className={
										'viz-node' + (isSelected ? ' is-selected' : '')
									}
									transform={`translate(${x - node.width / 2} ${y - node.height / 2})`}
									role="button"
									tabIndex={0}
									aria-label={getNodeLabel ? getNodeLabel(node) : node.ref}
									aria-pressed={isSelected}
									onPointerDown={(event) => startDrag(event, node.ref)}
									onPointerEnter={() => setHovered(node.ref)}
									onPointerLeave={() => setHovered(null)}
									onKeyDown={(event) => onKeyDown(event, node.ref)}
								>
									{renderNode(node, isSelected)}
								</g>
							);
						})}
				</g>
			</svg>
			<div className="viz-canvas-tools">
				<button
					type="button"
					aria-label="Zoom in"
					onClick={() => zoom(1.25)}
				>
					+
				</button>
				<button
					type="button"
					aria-label="Zoom out"
					onClick={() => zoom(0.8)}
				>
					−
				</button>
				<button type="button" onClick={fit}>
					Fit
				</button>
			</div>
		</div>
	);
}
