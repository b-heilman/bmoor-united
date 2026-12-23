import {create} from '@bmoor/error';

import type {LoaderInterface, LoaderTable} from '../loader.interface.ts';

export class JsonLoader implements LoaderInterface {
	async parse(content: Uint8Array): Promise<LoaderTable> {
		const rows = JSON.parse(new TextDecoder().decode(content));

		if (Array.isArray(rows)) {
			return {
				rows,
			};
		} else {
			throw create('expected a list of rows', {
				code: 'BM_ADAPTER_FILE_JSON',
			});
		}
	}

	// spread out over lines, so a commit shows what changed
	async serialize(table: LoaderTable): Promise<Uint8Array> {
		return new TextEncoder().encode(
			JSON.stringify(table.rows, null, 2) + '\n',
		);
	}
}
