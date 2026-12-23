import type {SqlDialect} from './dialect.interface.ts';
import type {SqlSettings} from './sql.interface.ts';

// runs one statement and returns its rows, this is where your driver goes
export type SqlQueryFn = (
	sql: string,
	params: unknown[],
) => Promise<object[]>;

export interface SqlAdapterSettings extends SqlSettings {
	dialect: SqlDialect;
	query: SqlQueryFn;
}
