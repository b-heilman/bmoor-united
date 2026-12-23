import type {SqlDialect} from './dialect.interface.ts';

export interface SqlPrepared {
	sql: string;
	params: unknown[];
}

export interface SqlSettings {
	dialect: SqlDialect;
	// model reference => table, a . is between the database schema and the table
	tables?: Record<string, string>;
}
