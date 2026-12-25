import type {SqlDialect} from './dialect.interface.ts';

export interface SqlPrepared {
	sql: string;
	params: unknown[];
}

export interface SqlSettings {
	dialect: SqlDialect;
	// model reference => table, a . is between the database schema and the table
	tables?: Record<string, string>;
	// field type => column type, for types of your own or to replace the dialect's
	types?: Record<string, string>;
}
