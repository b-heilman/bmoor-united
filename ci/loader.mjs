import * as tsNode from 'ts-node/esm';

export const load = tsNode.load;

// ts-node has its own copy of node's old resolver, it doesn't know newer exports like
// "./src/*.js".  Installed packages have no typescript, so node can find those itself
export async function resolve(specifier, context, nextResolve) {
	if (context.parentURL && context.parentURL.includes('/node_modules/')) {
		return nextResolve(specifier, context);
	} else {
		return tsNode.resolve(specifier, context, nextResolve);
	}
}
