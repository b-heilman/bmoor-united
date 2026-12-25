export type NodeReference = string;

export interface NodeSize {
	width: number;
	height: number;
}

// layouts and the canvas only need these, add whatever renderNode wants
export interface NodeLinkNode extends NodeSize {
	ref: NodeReference;
}

export type LinkEnd = 'none' | 'arrow' | 'many';

export interface NodeLinkLink {
	ref: string;
	from: NodeReference;
	to: NodeReference;
	label?: string;
	end?: LinkEnd; // an arrow by default
	isDashed?: boolean;
	// how far from the middle of the node it connects, so it can point at a row in a card
	fromOffset?: number;
	toOffset?: number;
}

// the middle of a node
export interface Position {
	x: number;
	y: number;
}

export type Positions = Map<NodeReference, Position>;

// what a link has to go through on its way, by the ref of the link
export type Turns = Map<string, Position[]>;

export interface Bounds {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

// screen = position * scale + offset
export interface Viewport {
	x: number;
	y: number;
	scale: number;
}
