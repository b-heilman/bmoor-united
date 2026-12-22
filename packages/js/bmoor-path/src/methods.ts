import {isArray, isObject} from '@bmoor/compare';
import type {
	DynamicObject,
	IgnoreSettings,
	ImplodeSettings,
	MappedObject,
} from '@bmoor/object';

import {Path} from './path.ts';

// one key per property, a list keeps its brackets: a.items[].b => a, items[], b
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

function connectPath(key: string, next: string = null): string {
	if (next) {
		if (next[0] === '[') {
			return key + next;
		} else {
			return key + '.' + next;
		}
	} else {
		return key;
	}
}

function joinPath(prefix: string, key: string): string {
	if (prefix) {
		return connectPath(prefix, key);
	} else {
		return key;
	}
}

function isSkipped(val: unknown, settings: ImplodeSettings): boolean {
	if (settings.skipInstanceOf) {
		return settings.skipInstanceOf.reduce(
			// eslint-disable-next-line  @typescript-eslint/no-explicit-any
			(agg: boolean, type: any) => agg || val instanceof type,
			false,
		);
	} else {
		return false;
	}
}

// finds every leaf path, values under an array get read back out by path later
function walk<T>(
	// eslint-disable-next-line  @typescript-eslint/no-explicit-any
	source: any,
	settings: ImplodeSettings,
	ignore: IgnoreSettings,
	prefix: string,
	rtn: MappedObject<T>,
	arrayPaths: Set<string>,
) {
	if (isArray(source)) {
		const path = connectPath(prefix, '[]');

		if (source.length) {
			// arrays don't eat a level of ignore, their items do
			for (const item of source) {
				walk(item, settings, ignore, path, rtn, arrayPaths);
			}
		} else {
			arrayPaths.add(path);
		}
	} else if (isObject(source) && !isSkipped(source, settings)) {
		for (const key in source) {
			const t = ignore[key];

			if (t !== true) {
				walk(
					source[key],
					settings,
					<IgnoreSettings>(t || {}),
					joinPath(prefix, key),
					rtn,
					arrayPaths,
				);
			}
		}
	} else if (prefix.indexOf('[]') !== -1) {
		arrayPaths.add(prefix);
	} else {
		rtn[prefix] = <T>source;
	}
}

// eslint-disable-next-line  @typescript-eslint/no-explicit-any
export function implode<T = any>(
	// eslint-disable-next-line  @typescript-eslint/no-explicit-any
	source: any,
	settings: ImplodeSettings = {},
): MappedObject<T> {
	const rtn = <MappedObject<T>>{};
	const arrayPaths = new Set<string>();

	walk(source, settings, settings.ignore || {}, '', rtn, arrayPaths);

	for (const path of arrayPaths) {
		// an empty array only matters if nothing else was found under it
		let covered = false;
		for (const other of arrayPaths) {
			if (other !== path && other.indexOf(path) === 0) {
				covered = true;
			}
		}

		if (!covered) {
			rtn[path] = <T>new Path(path).read(source);
		}
	}

	return rtn;
}

// eslint-disable-next-line  @typescript-eslint/no-explicit-any
export function explode<T = any>(
	mappings: MappedObject<T>,
	target: DynamicObject<T> = null,
): DynamicObject<T> {
	if (!target) {
		target = <DynamicObject<T>>{};
	}

	for (const key in mappings) {
		const path = new Path(key);

		path.write(target, mappings[key]);
	}

	return target;
}
