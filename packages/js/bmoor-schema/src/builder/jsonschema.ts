import {stripList} from '@bmoor/path';

import {DictionaryInterface} from '../dictionary.interface.ts';
import {fieldToKeys} from '../methods.ts';
import type {SchemaInterface} from '../schema.interface.ts';
import type {
	BuilderJSONSchemaNode,
	BuilderJSONSchemaObject,
} from './jsonschema.interface.ts';

// puts a list around the node for every [] on its key
function wrapLists(
	node: BuilderJSONSchemaNode,
	depth: number,
): BuilderJSONSchemaNode {
	let rtn = node;
	for (let i = 0; i < depth; i++) {
		rtn = {
			type: 'array',
			items: rtn,
		};
	}

	return rtn;
}

export function generateJsonSchema(
	env: DictionaryInterface,
	schema: SchemaInterface,
): BuilderJSONSchemaObject {
	const types = env.getTyping();
	const root: BuilderJSONSchemaObject = {
		type: 'object',
		properties: {},
	};

	for (const field of schema.getFields()) {
		const keys = fieldToKeys(field);
		const leaf = keys.pop();

		let cur = root;
		for (const key of keys) {
			const name = stripList(key);

			let node = cur.properties[name];
			if (!node) {
				node = wrapLists(
					{
						type: 'object',
						properties: {},
					},
					(key.length - name.length) / 2,
				);
				cur.properties[name] = node;
			}

			// fields go on what's in the list, not the list
			while ('items' in node) {
				node = node.items;
			}

			cur = <BuilderJSONSchemaObject>node;
		}

		const name = stripList(leaf);

		cur.properties[name] = wrapLists(
			{
				type: types.getType(field.getType()).alias.json,
			},
			(leaf.length - name.length) / 2,
		);
	}

	return root;
}
