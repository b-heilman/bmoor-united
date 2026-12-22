import {DynamicObject} from '@bmoor/object';
import {Path} from '@bmoor/path';
import {DictionaryInterface, FieldInfo} from '@bmoor/schema';

// one key per graphql field, a list keeps its brackets: a.items[].b => a, items[], b
export function pathToKeys(path: string): string[] {
	const rtn: string[] = [];

	for (const link of new Path(path).getChain()) {
		if (link.reference) {
			rtn.push(link.reference);
		}

		if (link.type === 'array') {
			rtn[rtn.length - 1] += '[]';
		}
	}

	return rtn;
}

export function stripList(key: string): string {
	return key.replace(/(\[\])+$/, '');
}

// the scalars graphql knows on its own, anything else has to be declared in the document
const BUILT_IN = ['ID', 'String', 'Int', 'Float', 'Boolean'];

export function trackScalar(scalars: Set<string>, type: string): string {
	if (!BUILT_IN.includes(type)) {
		scalars.add(type);
	}

	return type;
}

export function wrapMany(type: string, info: FieldInfo): string {
	if (info.isMany) {
		return '[' + type + ']';
	} else {
		return type;
	}
}

export function dictToGraphql(
	ctx: DictionaryInterface,
	root: DynamicObject,
	namespace: string,
): string {
	const children = [];
	const schema = [];

	for (const [key, value] of Object.entries(root)) {
		const name = stripList(key);
		const depth = (key.length - name.length) / 2; // items[][] is a list of lists

		let type = null;
		if (typeof value === 'object') {
			type = ctx.formatName(namespace + '_' + name);

			children.push(dictToGraphql(ctx, value, type));
		} else {
			type = value;
		}

		schema.push(
			name + ': ' + '['.repeat(depth) + type + ']'.repeat(depth),
		);
	}

	let content = `type ${namespace} {\n\t${schema.join('\n\t')}\n}`;

	if (children.length) {
		content = content + '\n' + children.join('\n');
	}

	return content;
}
