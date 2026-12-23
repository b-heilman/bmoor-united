import type {SqlDialect} from '../dialect.interface.ts';

export const sqlite: SqlDialect = {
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
