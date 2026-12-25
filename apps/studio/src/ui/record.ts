import type {ModelJSON} from '@bmoor/modeling';
import {readStructure} from '@bmoor/modeling-viz';

import type {Json} from './api.ts';

export interface RecordColumn {
	path: string;
	isPrimary: boolean;
	isNumber: boolean;
}

export function getColumns(model: ModelJSON): RecordColumn[] {
	const mounts = (model.relationships || []).map(({mount}) => mount);

	// mounts aren't stored, so they'd always be empty
	return readStructure(model.structure)
		.filter(({ref}) => !mounts.includes(ref))
		.map(({ref, path}) => {
			const info = model.info[ref];

			return {
				path,
				isPrimary: !!info.primary,
				isNumber:
					['number', 'int', 'float'].includes(info.type) &&
					!info.isMany &&
					!path.includes('[]'),
			};
		});
}

// a list path gives every value there is
export function readPath(record: unknown, path: string): unknown {
	const [key, ...rest] = path.split('.');
	const name = key.replace(/(\[\])+$/, '');

	if (record === null || record === undefined) {
		return undefined;
	} else {
		const value = record[name];

		if (!rest.length) {
			return value;
		} else if (Array.isArray(value)) {
			return value
				.flat(Infinity)
				.map((item) => readPath(item, rest.join('.')));
		} else {
			return readPath(value, rest.join('.'));
		}
	}
}

export function writePath(root: Json, path: string, value: unknown): void {
	const [key, ...rest] = path.split('.');
	const name = key.replace(/(\[\])+$/, '');
	const isList = name !== key;

	if (!rest.length) {
		root[name] = isList ? [] : value;
	} else if (isList) {
		const list = <Json[]>root[name] || [{}];

		root[name] = list;
		writePath(list[0], rest.join('.'), value);
	} else {
		const next = <Json>root[name] || {};

		root[name] = next;
		writePath(next, rest.join('.'), value);
	}
}

export function getRef(model: ModelJSON, record: Json): Json {
	const rtn = {};

	for (const {path, isPrimary} of getColumns(model)) {
		if (isPrimary) {
			writePath(rtn, path, readPath(record, path));
		}
	}

	return rtn;
}

export function getKey(model: ModelJSON, record: Json): string {
	return JSON.stringify(getRef(model, record));
}

// something to fill in
export function makeTemplate(model: ModelJSON): Json {
	const rtn = {};

	for (const {ref, path} of readStructure(model.structure)) {
		const isMount = (model.relationships || []).some(
			({mount}) => mount === ref,
		);
		const isHooked = ref in (model.hooks || {});

		if (!isMount && !isHooked) {
			writePath(rtn, path, null);
		}
	}

	return rtn;
}

export function formatCell(value: unknown): string {
	if (value === null || value === undefined) {
		return '';
	} else if (typeof value === 'object') {
		return JSON.stringify(value);
	} else {
		return String(value);
	}
}
