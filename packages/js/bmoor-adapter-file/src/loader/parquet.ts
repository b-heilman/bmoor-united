import {
	parquetMetadataAsync,
	parquetReadObjects,
	parquetSchema,
} from 'hyparquet';
import type {SchemaElement, SchemaTree} from 'hyparquet';
import {parquetWriteBuffer} from 'hyparquet-writer';

import {isList} from '@bmoor/modeling';
import type {RequestField} from '@bmoor/modeling';
import {Path, pathToKeys, stripList} from '@bmoor/path';

import type {LoaderInterface, LoaderTable} from '../loader.interface.ts';
import type {ParquetLoaderSettings} from './parquet.interface.ts';

interface ParquetColumn {
	tree: SchemaTree;
	read: (row: object) => unknown;
}

const types: Record<string, Partial<SchemaElement>> = {
	string: {
		type: 'BYTE_ARRAY',
		converted_type: 'UTF8',
	},
	int: {
		type: 'INT64',
	},
	timestamp_ms: {
		type: 'INT64',
	},
	timestamp_s: {
		type: 'INT64',
	},
	datetime: {
		type: 'INT64',
		converted_type: 'TIMESTAMP_MILLIS',
	},
	number: {
		type: 'DOUBLE',
	},
	float: {
		type: 'DOUBLE',
	},
	boolean: {
		type: 'BOOLEAN',
	},
};

// lists, structured values, and types I don't know
const json: Partial<SchemaElement> = {
	type: 'BYTE_ARRAY',
	converted_type: 'JSON',
};

function buildTree(field: RequestField): SchemaTree {
	let type = json;
	if (!isList(field) && field.type in types) {
		type = types[field.type];
	}

	return <SchemaTree>{
		children: [],
		element: Object.assign(
			{
				name: field.path,
				repetition_type: 'OPTIONAL',
			},
			type,
		),
	};
}

function flattenTree(tree: SchemaTree): SchemaElement[] {
	return [tree.element].concat(...tree.children.map(flattenTree));
}

// a list has two levels of its own: tags > list > element
function getListItem(tree: SchemaTree): SchemaTree {
	const {converted_type: converted, logical_type: logical} = tree.element;
	const isNative =
		converted === 'LIST' || (logical && logical.type === 'LIST');

	if (isNative && tree.children.length === 1) {
		const items = tree.children[0].children;

		if (items.length === 1) {
			return items[0];
		}
	}

	return null;
}

// does a nested column already have a place for this path
function hasPath(tree: SchemaTree, keys: string[]): boolean {
	let current = tree;

	for (let i = 0, c = keys.length; i < c && current; i++) {
		if (i > 0) {
			let found = null;
			for (const child of current.children) {
				if (child.element.name === stripList(keys[i])) {
					found = child;
				}
			}

			current = found;
		}

		if (current && keys[i].endsWith('[]')) {
			current = getListItem(current);
		}
	}

	return !!current;
}

function isTime(element: SchemaElement): boolean {
	const {converted_type: converted, logical_type: logical} = element;

	return (
		converted === 'DATE' ||
		converted === 'TIMESTAMP_MILLIS' ||
		converted === 'TIMESTAMP_MICROS' ||
		(logical && (logical.type === 'DATE' || logical.type === 'TIMESTAMP'))
	);
}

// the model's numbers have to go back to what the column wants.  Seconds has the paths, without
// their [], that aren't in ms
function toStored(
	tree: SchemaTree,
	value: unknown,
	path: string,
	seconds: Set<string>,
): unknown {
	const item = getListItem(tree);

	if (value === undefined || value === null) {
		return null;
	} else if (item && Array.isArray(value)) {
		return value.map((v) => toStored(item, v, path, seconds));
	} else if (tree.children.length) {
		const rtn = Object.assign({}, value);

		for (const child of tree.children) {
			const name = child.element.name;

			if (name in rtn) {
				rtn[name] = toStored(child, rtn[name], path + '.' + name, seconds);
			}
		}

		return rtn;
	} else if (value instanceof Date && !isTime(tree.element)) {
		if (tree.element.type === 'INT64') {
			return BigInt(value.getTime());
		} else {
			return value.toISOString();
		}
	} else if (typeof value === 'number' && isTime(tree.element)) {
		if (seconds.has(path)) {
			return new Date(value * 1000);
		} else {
			return new Date(value);
		}
	} else if (typeof value === 'number' && tree.element.type === 'INT64') {
		return BigInt(value);
	} else {
		return value;
	}
}

// what the file has stays in its order, then the fields it doesn't have yet
function getColumns(
	existing: SchemaTree[],
	fields: RequestField[],
): ParquetColumn[] {
	const missing = new Map(fields.map((field) => [field.path, field]));
	const rtn: ParquetColumn[] = [];

	for (const tree of existing) {
		const name = tree.element.name;
		const field = missing.get(name);

		if (field && !tree.children.length) {
			const path = new Path(name);

			missing.delete(name);
			rtn.push({
				tree: buildTree(field),
				read: (row) => path.read(<Record<string, unknown>>row),
			});
		} else {
			// nested columns keep their own schema, and cover every field inside of them
			for (const path of missing.keys()) {
				const keys = pathToKeys(path);

				if (stripList(keys[0]) === name && hasPath(tree, keys)) {
					missing.delete(path);
				}
			}

			rtn.push({
				tree,
				read: (row) => row[name],
			});
		}
	}

	for (const field of missing.values()) {
		const path = new Path(field.path);

		rtn.push({
			tree: buildTree(field),
			read: (row) => path.read(<Record<string, unknown>>row),
		});
	}

	return rtn;
}

export class ParquetLoader implements LoaderInterface {
	settings: ParquetLoaderSettings;

	constructor(settings: ParquetLoaderSettings = {}) {
		this.settings = settings;
	}

	async parse(content: Uint8Array): Promise<LoaderTable> {
		const file = <ArrayBuffer>(
			content.buffer.slice(
				content.byteOffset,
				content.byteOffset + content.byteLength,
			)
		);
		const metadata = await parquetMetadataAsync(file);
		const rows = await parquetReadObjects({
			file,
			metadata,
			compressors: this.settings.decompressors,
		});

		// parquet has a null for everything that's missing
		for (const row of rows) {
			for (const key of Object.keys(row)) {
				if (row[key] === null || row[key] === undefined) {
					delete row[key];
				}
			}
		}

		return {
			rows,
			source: parquetSchema(metadata).children,
		};
	}

	async serialize(
		table: LoaderTable,
		fields: RequestField[],
	): Promise<Uint8Array> {
		const columns = getColumns(<SchemaTree[]>table.source || [], fields);
		const seconds = new Set(
			fields
				.filter(({type}) => type === 'timestamp_s')
				.map(({path}) => path.replace(/\[\]/g, '')),
		);
		const root: SchemaElement = {
			name: 'root',
			num_children: columns.length,
		};

		return new Uint8Array(
			parquetWriteBuffer({
				codec: this.settings.codec || 'SNAPPY',
				compressors: this.settings.compressors,
				schema: [root].concat(
					...columns.map((column) => flattenTree(column.tree)),
				),
				columnData: columns.map((column) => ({
					name: column.tree.element.name,
					data: table.rows.map((row) =>
						toStored(
							column.tree,
							column.read(row),
							column.tree.element.name.replace(/\[\]/g, ''),
							seconds,
						),
					),
				})),
			}),
		);
	}
}
