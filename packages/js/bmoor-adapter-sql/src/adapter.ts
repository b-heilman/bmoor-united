import type {ContextSecurityInterface} from '@bmoor/context';
import {create} from '@bmoor/error';
import {fitRow, isList, isStructured} from '@bmoor/modeling';
import type {
	ModelInterface,
	RequestCreate,
	RequestDelete,
	RequestField,
	RequestRead,
	RequestUpdate,
	ServiceAdapterGenerics,
	ServiceAdapterInterface,
	ServiceSelectActionsType,
} from '@bmoor/modeling';

import type {SqlAdapterSettings} from './adapter.interface.ts';
import type {SqlColumn} from './dialect.interface.ts';
import type {SqlPrepared} from './sql.interface.ts';
import {
	prepareChanges,
	prepareColumns,
	prepareDelete,
	prepareInsert,
	prepareQuery,
	prepareTable,
	prepareUpdate,
} from './sql.ts';

export class SqlAdapter<
	AdapterT extends ServiceAdapterGenerics = ServiceAdapterGenerics,
> implements ServiceAdapterInterface<AdapterT> {
	settings: SqlAdapterSettings;

	constructor(settings: SqlAdapterSettings) {
		this.settings = settings;
	}

	// rows come back flat, with the types of the driver
	async run(
		prepared: SqlPrepared,
		fields: RequestField[],
	): Promise<AdapterT['structure'][]> {
		const rows = await this.settings.query(prepared.sql, prepared.params);

		return rows.map((row) => {
			const rtn = {};

			for (const field of fields) {
				const value = row[field.path];

				// a column always has a value, so null is what's missing
				if (value !== undefined && value !== null) {
					if (isList(field) || isStructured(field)) {
						rtn[field.path] = this.settings.dialect.fromJson(value);
					} else {
						rtn[field.path] = value;
					}
				}
			}

			return fitRow(rtn, fields);
		});
	}

	async install(model: ModelInterface): Promise<void> {
		const {sql, params} = prepareColumns(this.settings, model);
		const columns = <SqlColumn[]>await this.settings.query(sql, params);

		let changes: SqlPrepared[];
		if (columns.length) {
			changes = prepareChanges(this.settings, model, columns);
		} else {
			changes = [prepareTable(this.settings, model)];
		}

		for (const change of changes) {
			await this.settings.query(change.sql, change.params);
		}
	}

	async create(
		ctx: ContextSecurityInterface,
		request: RequestCreate,
	): Promise<AdapterT['reference'][]> {
		if (request.params.length) {
			return this.run(
				prepareInsert(this.settings, request),
				request.model.fields,
			);
		} else {
			return [];
		}
	}

	async read(
		ctx: ContextSecurityInterface,
		request: RequestRead,
		actions?: ServiceSelectActionsType,
	): Promise<AdapterT['structure'][]> {
		const types = Object.keys(actions || {});

		// better than quietly returning rows the action never ran on
		if (types.length) {
			throw create('actions are not supported', {
				code: 'BM_ADAPTER_SQL_ACTIONS',
				context: {
					actions: types,
				},
			});
		}

		// joined models all end up in one row, under their alias if they have one
		const fields = request.select.models
			.map((model) =>
				model.fields.map((field) =>
					Object.assign({}, field, {
						path: field.as || field.path,
						isMany: isList(field),
					}),
				),
			)
			.flat();

		return this.run(prepareQuery(this.settings, request), fields);
	}

	async update(
		ctx: ContextSecurityInterface,
		request: RequestUpdate,
	): Promise<AdapterT['structure'][]> {
		return this.run(
			prepareUpdate(this.settings, request),
			request.model.fields,
		);
	}

	async delete(
		ctx: ContextSecurityInterface,
		request: RequestDelete,
	): Promise<number> {
		const {sql, params} = prepareDelete(this.settings, request);

		return (await this.settings.query(sql, params)).length;
	}
}
