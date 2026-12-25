import type {SqlDialect} from '../dialect.interface.ts';

export const sqlite: SqlDialect = {
	types: {
		string: 'TEXT',
		number: 'REAL',
		float: 'REAL',
		int: 'INTEGER',
		timestamp_ms: 'INTEGER',
		timestamp_s: 'INTEGER',
		// there's no type for it, but iso text still sorts right
		datetime: 'TEXT',
		boolean: 'INTEGER',
		json: 'TEXT',
		object: 'TEXT',
	},

	// xinfo has the generated columns too
	columns(table, schema) {
		const params = [table];

		if (schema) {
			params.push(schema);
		}

		return {
			sql:
				'SELECT name AS "name", type AS "type", pk > 0 AS "isPrimary" ' +
				`FROM pragma_table_xinfo(${params.map(() => '?').join(', ')})`,
			params,
		};
	},

	// there's no DEFAULT for a single value
	missing: 'NULL',

	param() {
		return '?';
	},

	toBoolean(value) {
		return Number(value);
	},

	toJson(param) {
		return `json(${param})`;
	},

	fromJson(value) {
		if (typeof value === 'string') {
			return JSON.parse(value);
		} else {
			return value;
		}
	},

	compareJson(column) {
		return `json(${column})`;
	},

	anyItem(column, operator, param) {
		if (param) {
			return `EXISTS (SELECT 1 FROM json_tree(${column}) WHERE atom ${operator} ${param})`;
		} else {
			return `EXISTS (SELECT 1 FROM json_tree(${column}) WHERE type = 'null')`;
		}
	},

	toItem(value) {
		if (typeof value === 'boolean') {
			return Number(value);
		} else {
			return value;
		}
	},
};
