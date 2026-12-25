import {create} from '@bmoor/error';
import {isList, isStructured} from '@bmoor/modeling';
import type {RequestField} from '@bmoor/modeling';
import {Path} from '@bmoor/path';

import type {LoaderInterface, LoaderTable} from '../loader.interface.ts';

// an empty cell is undefined, only a quoted one ("") is empty text
function parseLines(content: string): string[][] {
	const rtn: string[][] = [];

	let line: string[] = [];
	let cell: string = undefined;
	let quoted = false;

	for (let i = 0, c = content.length; i < c; i++) {
		const char = content[i];

		if (quoted) {
			if (char !== '"') {
				cell += char;
			} else if (content[i + 1] === '"') {
				cell += char;
				i++;
			} else {
				quoted = false;
			}
		} else if (char === '"' && cell === undefined) {
			quoted = true;
			cell = '';
		} else if (char === ',') {
			line.push(cell);
			cell = undefined;
		} else if (char === '\n' || char === '\r') {
			if (char === '\r' && content[i + 1] === '\n') {
				i++;
			}

			line.push(cell);
			rtn.push(line);
			line = [];
			cell = undefined;
		} else {
			cell = (cell || '') + char;
		}
	}

	if (quoted) {
		throw create('csv quote is never closed', {
			code: 'BM_ADAPTER_FILE_CSV_QUOTE',
		});
	}

	// the last line doesn't need a line break
	if (cell !== undefined || line.length) {
		line.push(cell);
		rtn.push(line);
	}

	// blank lines aren't rows
	return rtn.filter((cells) => cells.length > 1 || cells[0] !== undefined);
}

function escapeCell(cell: string): string {
	if (cell === undefined) {
		return '';
	} else if (cell === '' || /[",\r\n]/.test(cell)) {
		return '"' + cell.replace(/"/g, '""') + '"';
	} else {
		return cell;
	}
}

function parseCell(field: RequestField, cell: string): unknown {
	if (field && (isList(field) || isStructured(field))) {
		try {
			return cell === '' ? undefined : JSON.parse(cell);
			// eslint-disable-next-line
		} catch (ex) {
			throw create('csv cell is not json', {
				code: 'BM_ADAPTER_FILE_CSV_JSON',
				context: {
					path: field.path,
					value: cell,
				},
			});
		}
	} else {
		return cell;
	}
}

function serializeCell(field: RequestField, value: unknown): string {
	if (value === undefined || value === null) {
		return undefined;
	} else if (field && (isList(field) || isStructured(field))) {
		return JSON.stringify(value);
	} else if (value instanceof Date) {
		return value.toISOString();
	} else if (typeof value === 'object') {
		return JSON.stringify(value);
	} else {
		return String(value);
	}
}

function indexFields(fields: RequestField[]): Map<string, RequestField> {
	return new Map(fields.map((field) => [field.path, field]));
}

// every column is a storage path.  Cells are read as text, the adapter turns them into the
// field's type.  Lists and structured values are json
export class CsvLoader implements LoaderInterface {
	async parse(
		content: Uint8Array,
		fields: RequestField[],
	): Promise<LoaderTable> {
		const index = indexFields(fields);
		const lines = parseLines(new TextDecoder().decode(content));
		const columns = (lines.shift() || []).map((column) => column || '');

		if (new Set(columns).size !== columns.length) {
			throw create('csv has duplicate columns', {
				code: 'BM_ADAPTER_FILE_CSV_COLUMNS',
				context: {
					columns,
				},
			});
		}

		const rows = lines.map((cells, dex) => {
			// a write would lose the extra cells
			if (cells.length > columns.length) {
				throw create('csv row has too many cells', {
					code: 'BM_ADAPTER_FILE_CSV_CELLS',
					context: {
						row: dex + 1,
						expected: columns.length,
						found: cells.length,
					},
				});
			}

			const rtn = {};
			for (let i = 0, c = cells.length; i < c; i++) {
				if (cells[i] !== undefined) {
					rtn[columns[i]] = parseCell(index.get(columns[i]), cells[i]);
				}
			}

			return rtn;
		});

		return {
			rows,
			source: columns,
		};
	}

	async serialize(
		table: LoaderTable,
		fields: RequestField[],
	): Promise<Uint8Array> {
		const index = indexFields(fields);
		// the file's own columns first, so nothing moves and nothing gets dropped
		const columns = Array.from(
			new Set((<string[]>table.source || []).concat(...index.keys())),
		);

		const readers = columns.map((column) => {
			const field = index.get(column);

			if (field) {
				const path = new Path(column);

				return (row: object) =>
					serializeCell(field, path.read(<Record<string, unknown>>row));
			} else {
				return (row: object) => serializeCell(null, row[column]);
			}
		});

		const lines = [columns].concat(
			table.rows.map((row) => readers.map((read) => read(row))),
		);

		return new TextEncoder().encode(
			lines
				.map((cells) => cells.map(escapeCell).join(',') + '\n')
				.join(''),
		);
	}
}
