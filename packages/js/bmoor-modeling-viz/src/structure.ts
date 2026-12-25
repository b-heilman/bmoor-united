import type {SchemaFieldSet, SchemaStructure} from '@bmoor/schema';

function readNested(
	value: unknown,
	path: string,
	rtn: SchemaFieldSet,
): void {
	if (typeof value === 'string') {
		rtn.push({
			path,
			ref: value,
		});
	} else if (Array.isArray(value)) {
		readNested(value[0], path + '[]', rtn);
	} else if (value) {
		for (const [key, next] of Object.entries(value)) {
			readNested(next, path ? path + '.' + key : key, rtn);
		}
	}
}

// the same thing reduceStructure does in @bmoor/schema.  I only want its types, or a page
// ends up with the whole library
export function readStructure(structure: SchemaStructure): SchemaFieldSet {
	if (Array.isArray(structure)) {
		return structure.map(({path, ref}) => ({
			path,
			// without a ref it goes by its path
			ref: ref || path,
		}));
	} else {
		const rtn: SchemaFieldSet = [];

		readNested(structure, '', rtn);

		return rtn;
	}
}

export function countLists(path: string): number {
	return path.split('[]').length - 1;
}
