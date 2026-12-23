import type {SqlDialect} from '../dialect.interface.ts';

export const postgres: SqlDialect = {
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
