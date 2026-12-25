import type {SqlDialect} from '../dialect.interface.ts';

export const postgres: SqlDialect = {
	types: {
		string: 'TEXT',
		number: 'DOUBLE PRECISION',
		float: 'DOUBLE PRECISION',
		int: 'BIGINT',
		// numbers, so what's in there never depends on a driver or a time zone
		timestamp_ms: 'BIGINT',
		timestamp_s: 'BIGINT',
		datetime: 'TIMESTAMPTZ',
		boolean: 'BOOLEAN',
		json: 'JSONB',
		object: 'JSONB',
	},

	// to_regclass finds the same table a query would
	columns(table, schema) {
		return {
			sql:
				'SELECT a.attname AS "name", ' +
				'format_type(a.atttypid, a.atttypmod) AS "type", ' +
				'COALESCE(a.attnum = ANY(i.indkey), false) AS "isPrimary" ' +
				'FROM pg_attribute a LEFT JOIN pg_index i ' +
				'ON i.indrelid = a.attrelid AND i.indisprimary ' +
				'WHERE a.attrelid = to_regclass(' +
				"concat_ws('.', quote_ident($1::text), quote_ident($2::text))) " +
				'AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum',
			params: [schema || null, table],
		};
	},

	missing: 'DEFAULT',

	param(position) {
		return '$' + position;
	},

	toBoolean(value) {
		return value;
	},

	// by way of text, or some drivers turn the json into json again
	toJson(param) {
		return `${param}::text::jsonb`;
	},

	// the driver already parsed it
	fromJson(value) {
		return value;
	},

	compareJson(column) {
		return `${column}::jsonb`;
	},

	anyItem(column, operator, param) {
		const items = `jsonb_path_query(${column}::jsonb, '$.**') AS item(value)`;

		if (param) {
			const target = this.toJson(param);

			// jsonb can order different types, I don't want 'a' to be less than 1
			return (
				`EXISTS (SELECT 1 FROM ${items} WHERE ` +
				`jsonb_typeof(item.value) = jsonb_typeof(${target}) AND ` +
				`item.value ${operator} ${target})`
			);
		} else {
			return `EXISTS (SELECT 1 FROM ${items} WHERE item.value = 'null'::jsonb)`;
		}
	},

	toItem(value) {
		return JSON.stringify(value);
	},
};
