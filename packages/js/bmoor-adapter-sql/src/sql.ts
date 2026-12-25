import {create} from '@bmoor/error';
import {
	fitValue,
	getStorageModel,
	isList,
	isStructured,
	readOffset,
} from '@bmoor/modeling';
import type {
	ModelInterface,
	RequestCreate,
	RequestDelete,
	RequestField,
	RequestJoinMapping,
	RequestRead,
	RequestSelect,
	RequestSeries,
	RequestSort,
	RequestUpdate,
	RequestWhereExpression,
} from '@bmoor/modeling';

import type {SqlColumn} from './dialect.interface.ts';
import type {SqlPrepared, SqlSettings} from './sql.interface.ts';

interface SqlLink {
	from: string;
	to: string;
	optional: boolean;
	mappings: RequestJoinMapping[];
}

const operators = {
	eq: '=',
	lt: '<',
	lte: '<=',
	gt: '>',
	gte: '>=',
};

function quote(name: string): string {
	return '"' + name.replace(/"/g, '""') + '"';
}

function quoteColumn(series: string, path: string): string {
	return quote(series) + '.' + quote(path);
}

function getTable(settings: SqlSettings, name: string): string[] {
	const tables = settings.tables || {};

	if (tables[name]) {
		return tables[name].split('.');
	} else {
		return [name];
	}
}

function quoteTable(settings: SqlSettings, name: string): string {
	return getTable(settings, name).map(quote).join('.');
}

function getColumnType(
	settings: SqlSettings,
	name: string,
	field: RequestField,
): string {
	const types = Object.assign({}, settings.dialect.types, settings.types);

	let rtn = types[field.type];
	if (isList(field)) {
		rtn = types.json;
	}

	if (rtn) {
		return rtn;
	} else {
		throw create('no column type for field type', {
			code: 'BM_ADAPTER_SQL_TYPE',
			context: {
				model: name,
				path: field.path,
				type: field.type,
			},
		});
	}
}

function getPrimaryPaths(model: ModelInterface): string[] {
	return model.getPrimaryFields().map((field) => field.getStoragePath());
}

// only the primary key is NOT NULL.  The model checks what's required, and a column would
// still want a value after its field is gone
export function prepareTable(
	settings: SqlSettings,
	model: ModelInterface,
): SqlPrepared {
	const {name, fields} = getStorageModel(model);
	const primary = getPrimaryPaths(model);
	const lines = fields.map((field) => {
		let rtn = `${quote(field.path)} ${getColumnType(settings, name, field)}`;

		// sqlite would take a null in a primary key
		if (primary.includes(field.path)) {
			rtn += ' NOT NULL';
		}

		return rtn;
	});

	lines.push(`PRIMARY KEY (${primary.map(quote).join(', ')})`);

	return {
		sql:
			`CREATE TABLE IF NOT EXISTS ${quoteTable(settings, name)}` +
			` (${lines.join(', ')})`,
		params: [],
	};
}

export function prepareColumns(
	settings: SqlSettings,
	model: ModelInterface,
): SqlPrepared {
	const [table, schema] = getTable(settings, model.getReference())
		.slice(0)
		.reverse();

	return settings.dialect.columns(table, schema);
}

// did I make this column for another type?  Types I'd never use are somebody's own choice,
// so those are fine
function isOtherType(
	settings: SqlSettings,
	field: RequestField,
	expected: string,
	found: string,
): boolean {
	const type = found.toLowerCase();
	const known = Object.values(settings.dialect.types)
		.concat(Object.values(settings.types || {}))
		.map((value) => value.toLowerCase());
	// what the dialect has for it is fine too, that's from before it was replaced
	const own = [
		expected,
		settings.dialect.types[isList(field) ? 'json' : field.type] ||
			expected,
	].map((value) => value.toLowerCase());

	return known.includes(type) && !own.includes(type);
}

// what it takes to get an existing table to fit the model.  It only ever adds, and throws
// on what could lose data
export function prepareChanges(
	settings: SqlSettings,
	model: ModelInterface,
	columns: SqlColumn[],
): SqlPrepared[] {
	const {name, fields} = getStorageModel(model);
	const existing = new Map(columns.map((column) => [column.name, column]));
	const primary = getPrimaryPaths(model);
	const found = columns
		.filter((column) => column.isPrimary)
		.map((column) => column.name);
	const rtn: SqlPrepared[] = [];

	// a table made by hand might not have a primary key, but it needs the columns
	if (
		primary.some((path) => !existing.has(path)) ||
		(found.length &&
			found.slice(0).sort().join() !== primary.slice(0).sort().join())
	) {
		throw create('primary key of table is different', {
			code: 'BM_ADAPTER_SQL_PRIMARY_CHANGED',
			context: {
				model: name,
				expected: primary,
				found,
			},
		});
	}

	for (const field of fields) {
		const type = getColumnType(settings, name, field);
		const column = existing.get(field.path);

		if (!column) {
			rtn.push({
				sql:
					`ALTER TABLE ${quoteTable(settings, name)}` +
					` ADD COLUMN ${quote(field.path)} ${type}`,
				params: [],
			});
		} else if (isOtherType(settings, field, type, column.type)) {
			throw create('type of column is different', {
				code: 'BM_ADAPTER_SQL_TYPE_CHANGED',
				context: {
					model: name,
					path: field.path,
					expected: type,
					found: column.type,
				},
			});
		}
	}

	return rtn;
}

// not every driver takes a date, and some would use the server's time zone
function toParam(value: unknown): unknown {
	if (value instanceof Date) {
		return value.toISOString();
	} else {
		return value;
	}
}

// collects the params while the sql is put together
class SqlWriter {
	settings: SqlSettings;
	params: unknown[];
	fields: Map<string, RequestField>;

	constructor(settings: SqlSettings, models: RequestSeries[]) {
		this.settings = settings;
		this.params = [];
		this.fields = new Map();

		for (const model of models) {
			for (const field of model.fields || []) {
				this.fields.set(
					quoteColumn(model.series || model.name, field.path),
					field,
				);
			}
		}
	}

	addParam(value: unknown): string {
		this.params.push(value);

		return this.settings.dialect.param(this.params.length);
	}

	// a value the way its column stores it
	addValue(field: RequestField, value: unknown): string {
		const dialect = this.settings.dialect;
		const fitted = fitValue(field, value);

		if (fitted === undefined || fitted === null) {
			return 'NULL';
		} else if (isList(field) || isStructured(field)) {
			return dialect.toJson(this.addParam(JSON.stringify(fitted)));
		} else if (typeof fitted === 'boolean') {
			return this.addParam(dialect.toBoolean(fitted));
		} else {
			return this.addParam(toParam(fitted));
		}
	}

	// matches the same rows as buildMatcher in @bmoor/modeling does
	writeCompare(
		series: string,
		path: string,
		operator: string,
		value: unknown,
	): string {
		const dialect = this.settings.dialect;
		const column = quoteColumn(series, path);
		const field = this.fields.get(column) || {path};
		const comparison = operators[operator];

		if (!comparison) {
			throw create('unknown where operator', {
				code: 'BM_ADAPTER_SQL_OPERATOR',
				context: {
					path,
					operator,
				},
			});
		}

		// undefined is a mistake in the query, and nothing is more or less than null
		if (
			value === undefined ||
			((value === null || Number.isNaN(value)) && operator !== 'eq')
		) {
			return '1 = 0';
		} else if (
			isList(field) &&
			value !== null &&
			typeof value === 'object' &&
			!(value instanceof Date)
		) {
			// items are compared one by one, none of them are a list
			return '1 = 0';
		} else if (isList(field)) {
			if (value === null) {
				// either there's no list, or there's a null in it
				return `(${column} IS NULL OR ${dialect.anyItem(column, comparison, null)})`;
			} else {
				const param = this.addParam(
					dialect.toItem(toParam(fitValue(field, value))),
				);

				return dialect.anyItem(column, comparison, param);
			}
		} else if (value === null) {
			return `${column} IS NULL`;
		} else if (isStructured(field)) {
			return `${dialect.compareJson(column)} ${comparison} ${this.addValue(field, value)}`;
		} else {
			return `${column} ${comparison} ${this.addValue(field, value)}`;
		}
	}

	writeIn(series: string, path: string, value: unknown): string {
		if (!Array.isArray(value)) {
			throw create('in expects an array', {
				code: 'BM_ADAPTER_SQL_IN',
				context: {
					path,
				},
			});
		}

		const column = quoteColumn(series, path);
		const field = this.fields.get(column) || {path};
		const isPlain = !isList(field) && !isStructured(field);
		const rtn: string[] = [];
		const params: string[] = [];

		for (const v of value) {
			if (isPlain && v !== undefined && v !== null) {
				params.push(this.addValue(field, v));
			} else {
				rtn.push(this.writeCompare(series, path, 'eq', v));
			}
		}

		if (params.length) {
			rtn.push(`${column} IN (${params.join(', ')})`);
		}

		if (rtn.length) {
			return '(' + rtn.join(' OR ') + ')';
		} else {
			return '1 = 0';
		}
	}

	writeExpression(expression: RequestWhereExpression): string {
		const parts = expression.conditions.map((condition) => {
			if ('conditions' in condition) {
				return '(' + this.writeExpression(condition) + ')';
			} else if (condition.operator === 'in') {
				return this.writeIn(
					condition.series,
					condition.path,
					condition.value,
				);
			} else {
				return this.writeCompare(
					condition.series,
					condition.path,
					condition.operator,
					condition.value,
				);
			}
		});

		if (expression.join === 'or') {
			// an empty or matches nothing, deleting an empty list of ids can come in as one
			return parts.join(' OR ') || '1 = 0';
		} else {
			return parts.join(' AND ') || '1 = 1';
		}
	}

	writeWhere(where?: RequestWhereExpression): string {
		if (where) {
			return ' WHERE ' + this.writeExpression(where);
		} else {
			return '';
		}
	}
}

function writeReturning(fields: RequestField[]): string {
	return (
		' RETURNING ' + fields.map((field) => quote(field.path)).join(', ')
	);
}

function getLinks(models: RequestSeries[]): SqlLink[] {
	const rtn: SqlLink[] = [];

	for (const model of models) {
		for (const join of model.joins || []) {
			rtn.push({
				from: model.series || model.name,
				to: join.toSeries,
				optional: join.optional,
				mappings: join.mappings,
			});
		}
	}

	return rtn;
}

// a series is joined once, on every link it has with the ones before it
function writeFrom(settings: SqlSettings, select: RequestSelect): string {
	let links = getLinks(select.models);
	let rtn = '';

	const placed = new Set<string>();

	for (const model of select.models) {
		const series = model.series || model.name;
		const table = `${quoteTable(settings, model.name)} AS ${quote(series)}`;

		if (placed.size) {
			const mine = links.filter(
				(link) =>
					(link.from === series && placed.has(link.to)) ||
					(link.to === series && placed.has(link.from)),
			);

			if (!mine.length) {
				throw create('series is not joined to the ones before it', {
					code: 'BM_ADAPTER_SQL_DETACHED',
					context: {
						series,
					},
				});
			}

			const on = mine
				.map((link) =>
					link.mappings.map(
						(mapping) =>
							quoteColumn(link.from, mapping.from) +
							' = ' +
							quoteColumn(link.to, mapping.to),
					),
				)
				.flat()
				.join(' AND ');

			let type = 'INNER JOIN';
			if (mine.some((link) => link.optional)) {
				type = 'LEFT JOIN';
			}

			links = links.filter((link) => !mine.includes(link));
			rtn += ` ${type} ${table} ON ${on}`;
		} else {
			rtn = table;
		}

		placed.add(series);
	}

	if (links.length) {
		throw create('join to an unknown series', {
			code: 'BM_ADAPTER_SQL_JOIN',
			context: {
				series: links.map((link) => link.to),
			},
		});
	}

	return rtn;
}

// databases don't agree on where a null goes, so this is the same order as sortRows
function writeSort(sort: RequestSort): string {
	const column = quoteColumn(sort.series, sort.path);

	if (sort.ascending) {
		return `${column} ASC NULLS FIRST`;
	} else {
		return `${column} DESC NULLS LAST`;
	}
}

export function prepareQuery(
	settings: SqlSettings,
	request: RequestRead,
): SqlPrepared {
	const select = request.select;
	const writer = new SqlWriter(settings, select.models);
	const columns = select.models
		.map((model) =>
			model.fields.map(
				(field) =>
					quoteColumn(model.series || model.name, field.path) +
					' AS ' +
					quote(field.as || field.path),
			),
		)
		.flat();

	let sql =
		`SELECT ${columns.join(', ')} FROM ${writeFrom(settings, select)}` +
		writer.writeWhere(request.where);

	if (select.sorts && select.sorts.length) {
		sql += ' ORDER BY ' + select.sorts.map(writeSort).join(', ');
	}

	if (select.offset) {
		const {start, limit} = readOffset(select.offset);

		sql += ` LIMIT ${limit} OFFSET ${start}`;
	}

	return {
		sql,
		params: writer.params,
	};
}

export function prepareInsert(
	settings: SqlSettings,
	request: RequestCreate,
): SqlPrepared {
	const {name, fields} = request.model;
	const writer = new SqlWriter(settings, [request.model]);

	// leave out what no row has, so the database can fill in its defaults
	let used = fields.filter((field) =>
		request.params.some((row) => row[field.path] !== undefined),
	);
	if (!used.length) {
		used = fields;
	}

	const rows = request.params.map((row) => {
		const values = used.map((field) => {
			if (row[field.path] === undefined) {
				return settings.dialect.missing;
			} else {
				return writer.addValue(field, row[field.path]);
			}
		});

		return '(' + values.join(', ') + ')';
	});

	return {
		sql:
			`INSERT INTO ${quoteTable(settings, name)}` +
			` (${used.map((field) => quote(field.path)).join(', ')})` +
			` VALUES ${rows.join(', ')}` +
			writeReturning(fields),
		params: writer.params,
	};
}

export function prepareUpdate(
	settings: SqlSettings,
	request: RequestUpdate,
): SqlPrepared {
	const {name, fields} = request.model;
	const delta = request.params[0];
	const writer = new SqlWriter(settings, [request.model]);
	const changed = fields.filter(
		(field) => delta[field.path] !== undefined,
	);

	if (changed.length) {
		const sets = changed.map(
			(field) =>
				`${quote(field.path)} = ${writer.addValue(field, delta[field.path])}`,
		);

		return {
			sql:
				`UPDATE ${quoteTable(settings, name)} AS ${quote(name)}` +
				` SET ${sets.join(', ')}` +
				writer.writeWhere(request.where) +
				writeReturning(fields),
			params: writer.params,
		};
	} else {
		// nothing to set, but the rows are still expected back
		return prepareQuery(settings, {
			select: {
				models: [request.model],
			},
			where: request.where,
		});
	}
}

export function prepareDelete(
	settings: SqlSettings,
	request: RequestDelete,
): SqlPrepared {
	const {name, fields} = request.model;
	const writer = new SqlWriter(settings, [{name, fields}]);

	return {
		sql:
			`DELETE FROM ${quoteTable(settings, name)} AS ${quote(name)}` +
			writer.writeWhere(request.where) +
			' RETURNING 1 AS "deleted"',
		params: writer.params,
	};
}
