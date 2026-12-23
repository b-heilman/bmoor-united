import type {RequestField} from '@bmoor/modeling';

export interface LoaderTable {
	// nested, or flat by storage path.  The adapter nests them and fixes the types
	rows: object[];
	// whatever the loader needs to write the file back the way it was
	source?: unknown;
}

// fields are the model's, a file can have more than those
export interface LoaderInterface {
	parse(content: Uint8Array, fields: RequestField[]): Promise<LoaderTable>;
	// rows are nested and typed by now
	serialize(
		table: LoaderTable,
		fields: RequestField[],
	): Promise<Uint8Array>;
}
