# @bmoor/viz

The React components the other viz packages share: layout, tables, forms, and a canvas for
nodes and links.

## Where it fits

It has no `@bmoor/*` dependencies and knows nothing about models or graphs.
`@bmoor/modeling-viz` and `@bmoor/graph-viz` build on it. React is a peer dependency.

## Usage

Import the stylesheet once. Everything reads its colors from the `--viz-*` variables in
there, light and dark, so override those to match your app.

```tsx
import {NodeLink, layoutLayers} from '@bmoor/viz';
import '@bmoor/viz/style.css';

const nodes = [
	{ref: 'a', width: 80, height: 32},
	{ref: 'b', width: 80, height: 32},
];
const links = [{ref: 'a-b', from: 'a', to: 'b', label: 'uses'}];
const {positions, turns} = layoutLayers(nodes, links);

export function Diagram() {
	return (
		<NodeLink
			label="What uses what"
			linkShape="curve"
			nodes={nodes}
			links={links}
			positions={positions}
			turns={turns}
			renderNode={(node) => (
				<>
					<rect width={node.width} height={node.height} />
					<text x={8} y={20}>
						{node.ref}
					</text>
				</>
			)}
		/>
	);
}
```

The canvas needs a parent with a height. Drag or scroll to pan, pinch or ctrl + scroll to
zoom, drag a node to move it.

## What's in it

| Export | What |
| --- | --- |
| `NodeLink` | the canvas, you draw the nodes as svg |
| `layoutLayers` | columns from left to right, for things that point at each other |
| `layoutForce` | pushes nodes apart and links together, the same input gives the same result |
| `Panel`, `Split`, `Tabs`, `Button`, `Message` | layout |
| `Table` | rows you can select |
| `TextField`, `SelectField`, `CheckField` | form fields with a label and an error |
| `fitBounds`, `getBounds`, `zoomAt`, `drawLink` | the math under the canvas |
