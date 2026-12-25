import {pathToKeys, stripList} from '@bmoor/path';

// a copy with every value of one path converted, everything around it stays as it was
export function convertPath<T>(
	root: T,
	path: string,
	fn: (value: unknown) => unknown,
): T {
	// depth is how many lists are still in between
	function convert(
		value: unknown,
		keys: string[],
		depth: number,
	): unknown {
		if (depth && Array.isArray(value)) {
			return value.map((item) => convert(item, keys, depth - 1));
		} else if (!keys.length) {
			return fn(value);
		} else if (typeof value === 'object' && value !== null) {
			const name = stripList(keys[0]);

			if (name in value) {
				return Object.assign({}, value, {
					[name]: convert(
						value[name],
						keys.slice(1),
						keys[0].split('[]').length - 1,
					),
				});
			} else {
				return value;
			}
		} else {
			return value;
		}
	}

	return <T>convert(root, pathToKeys(path), 0);
}
