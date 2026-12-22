import {DynamicObject, set} from '@bmoor/object';
import {stripList} from '@bmoor/path';
import {toCamelCase} from '@bmoor/string';

import type {DictionaryInterface} from '../dictionary.interface.ts';
import {FieldNeed} from '../field.interface.ts';
import {fieldToKeys} from '../methods.ts';
import type {SchemaInterface} from '../schema.interface.ts';

export function dictToTypescript(
	root: DynamicObject,
	namespace: string,
): string {
	const children = [];
	const schema = [];

	for (const [key, value] of Object.entries(root)) {
		if (typeof value === 'object') {
			const name = stripList(key);
			const child = toCamelCase(namespace + '_' + name);

			children.push(dictToTypescript(value, child));
			schema.push(name + ': ' + child + key.slice(name.length));
		} else {
			schema.push(key + ': ' + value);
		}
	}

	let content = `interface ${namespace} {\n\t${schema.join('\n\t')}\n}`;

	if (children.length) {
		content = content + '\n' + children.join('\n');
	}

	return content;
}

export function generateTypescript(
	env: DictionaryInterface,
	schema: SchemaInterface,
): string {
	const root = {};
	const name = toCamelCase(schema.getReference());

	for (const field of schema.getFields()) {
		const info = field.getInfo();
		const mount = schema.getMountRelationship(field.getReference());

		// a mount gets typed as the interface of the schema it holds
		let type = null;
		if (mount) {
			type = toCamelCase(mount.other);
		} else {
			type = env.getTyping().getType(field.getType()).alias.typescript;
		}

		const keys = fieldToKeys(field);
		const last = keys.length - 1;
		const name = stripList(keys[last]);

		const list = keys[last].slice(name.length);

		keys[last] = name + (info.need === FieldNeed.optional ? '?' : '');

		set(
			root,
			keys,
			type + list + (info.need === FieldNeed.nullable ? '|null' : ''),
		);
	}

	return dictToTypescript(root, name);
}
