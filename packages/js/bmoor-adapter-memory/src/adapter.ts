import type {ContextSecurityInterface} from '@bmoor/context';
import {create} from '@bmoor/error';
import {buildMatcher, pickRows, selectRows} from '@bmoor/modeling';
import type {
	ModelInterface,
	RequestCreate,
	RequestDelete,
	RequestParameters,
	RequestRead,
	RequestUpdate,
	ServiceAdapterGenerics,
	ServiceAdapterInterface,
	ServiceSelectActionsType,
} from '@bmoor/modeling';
import {explode} from '@bmoor/path';

import type {MemoryAdapterRows} from './adapter.interface.ts';

// writing a list path only touches the items it has values for, so an old list needs to be
// cleared first or a shorter one keeps its extra items
function clearLists(delta: RequestParameters): RequestParameters {
	const rtn = {};

	for (const path of Object.keys(delta)) {
		const pos = path.indexOf('[]');

		if (pos !== -1) {
			rtn[path.substring(0, pos)] = null;
		}
	}

	return rtn;
}

// everything is copied on the way in and out, so nobody can change a stored row by accident
export class MemoryAdapter<
	AdapterT extends ServiceAdapterGenerics = ServiceAdapterGenerics,
> implements ServiceAdapterInterface<AdapterT> {
	tables: Map<string, AdapterT['structure'][]>;

	constructor(rows: MemoryAdapterRows = {}) {
		this.tables = new Map(Object.entries(structuredClone(rows)));
	}

	getRows(name: string): AdapterT['structure'][] {
		let rows = this.tables.get(name);

		if (!rows) {
			rows = [];
			this.tables.set(name, rows);
		}

		return rows;
	}

	async install(model: ModelInterface): Promise<void> {
		this.getRows(model.getReference());
	}

	async create(
		ctx: ContextSecurityInterface,
		request: RequestCreate,
	): Promise<AdapterT['reference'][]> {
		const created = request.params.map((params) =>
			explode(structuredClone(params)),
		);

		this.getRows(request.model.name).push(...created);

		return structuredClone(created);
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
				code: 'BM_ADAPTER_MEMORY_ACTIONS',
				context: {
					actions: types,
				},
			});
		}

		return structuredClone(
			selectRows(this.getRows(request.select.models[0].name), request),
		);
	}

	async update(
		ctx: ContextSecurityInterface,
		request: RequestUpdate,
	): Promise<AdapterT['structure'][]> {
		const delta = request.params[0];
		const changes = Object.assign(clearLists(delta), delta);
		const matched = this.getRows(request.model.name).filter(
			buildMatcher(request.where, request.model.fields),
		);

		for (const row of matched) {
			// a copy for each row, or they'd share any objects in the delta
			explode(structuredClone(changes), row);
		}

		return structuredClone(pickRows(matched, request.model.fields));
	}

	async delete(
		ctx: ContextSecurityInterface,
		request: RequestDelete,
	): Promise<number> {
		const rows = this.getRows(request.model.name);
		const matches = buildMatcher(request.where, request.model.fields);
		const kept = rows.filter((row) => !matches(row));

		this.tables.set(request.model.name, kept);

		return rows.length - kept.length;
	}
}
