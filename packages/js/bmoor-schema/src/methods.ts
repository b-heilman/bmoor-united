import {pathToKeys} from '@bmoor/path';

import type {FieldInterface} from './field.interface.ts';

// tags with isMany and tags[] are the same list, so both come out as tags[]. A toMany
// mount is always a list
export function fieldToKeys(field: FieldInterface): string[] {
	const keys = pathToKeys(field.getPath());
	const last = keys.length - 1;
	const mount = field
		.getSchema()
		.getMountRelationship(field.getReference());

	const isList =
		field.getInfo().isMany || (mount && mount.type === 'toMany');
	if (isList && !keys[last].endsWith('[]')) {
		keys[last] += '[]';
	}

	return keys;
}
