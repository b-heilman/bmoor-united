import type {SqlPrepared} from './sql.interface.ts';

// a column the table has now
export interface SqlColumn {
	name: string;
	type: string;
	isPrimary: boolean | number;
}

// what postgres and sqlite do differently, any database with RETURNING should fit
export interface SqlDialect {
	// column types by field type, lists use the one for json
	types: Record<string, string>;
	// reads the SqlColumns of a table, no rows if there isn't one
	columns(table: string, schema?: string): SqlPrepared;

	// the placeholder for a param, positions start at 1
	param(position: number): string;
	// goes in an insert for a value the row doesn't have
	missing: string;

	// booleans, for databases without them
	toBoolean(value: boolean): unknown;

	// structured values and lists are json.  They're sent as text, this turns the
	// placeholder into json
	toJson(param: string): string;
	fromJson(value: unknown): unknown;
	// makes a json column something you can compare to toJson
	compareJson(column: string): string;
	// true if any value inside of a json list matches, a null param is a search for nulls
	anyItem(column: string, operator: string, param: string): string;
	// list items are compared to this
	toItem(value: unknown): unknown;
}
