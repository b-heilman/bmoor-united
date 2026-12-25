import type {ContextSecurityInterface} from '@bmoor/context';
import {create} from '@bmoor/error';
import {fitRow, readOffset} from '@bmoor/modeling';
import type {
	ModelInterface,
	RequestCreate,
	RequestDelete,
	RequestRead,
	RequestUpdate,
	ServiceAdapterGenerics,
	ServiceAdapterInterface,
	ServiceSelectActionsType,
} from '@bmoor/modeling';
import {explode} from '@bmoor/path';

import type {
	MongoAdapterSettings,
	MongoCollectionInterface,
	MongoDocument,
} from './adapter.interface.ts';
import {
	buildChanges,
	buildFilter,
	buildProjection,
	toMongoPath,
} from './query.ts';

// a document is a row in the storage shape, so there's nothing to translate but the queries
export class MongoAdapter<
	AdapterT extends ServiceAdapterGenerics = ServiceAdapterGenerics,
> implements ServiceAdapterInterface<AdapterT> {
	settings: MongoAdapterSettings;

	constructor(settings: MongoAdapterSettings) {
		this.settings = settings;
	}

	getCollection(name: string): MongoCollectionInterface {
		const collections = this.settings.collections || {};

		return this.settings.db.collection(collections[name] || name);
	}

	// mongo makes the collection by itself, but only _id is unique without an index
	async install(model: ModelInterface): Promise<void> {
		const paths = model
			.getPrimaryFields()
			.map((field) => toMongoPath(field.getStoragePath()));

		if (paths.length !== 1 || paths[0] !== '_id') {
			const keys: Record<string, 1> = {};

			for (const path of paths) {
				keys[path] = 1;
			}

			await this.getCollection(model.getReference()).createIndex(keys, {
				unique: true,
			});
		}
	}

	async create(
		ctx: ContextSecurityInterface,
		request: RequestCreate,
	): Promise<AdapterT['reference'][]> {
		const {name, fields} = request.model;
		const rows = request.params.map(
			(params) => <MongoDocument>fitRow(explode(params), fields),
		);

		// mongo throws on an empty list
		if (rows.length) {
			await this.getCollection(name).insertMany(rows);
		}

		// the driver adds an _id to what it inserts, not every model has a place for it
		if (!fields.some((field) => field.path === '_id')) {
			for (const row of rows) {
				delete row['_id'];
			}
		}

		return rows;
	}

	async read(
		ctx: ContextSecurityInterface,
		request: RequestRead,
		actions?: ServiceSelectActionsType,
	): Promise<AdapterT['structure'][]> {
		const {models, sorts, offset} = request.select;
		const types = Object.keys(actions || {});

		// better than quietly returning rows the action never ran on
		if (types.length) {
			throw create('actions are not supported', {
				code: 'BM_ADAPTER_MONGO_ACTIONS',
				context: {
					actions: types,
				},
			});
		}

		// services join through each other, so this only comes from a hand built request
		if (models.length > 1) {
			throw create('can not join collections', {
				code: 'BM_ADAPTER_MONGO_JOIN',
				context: {
					models: models.map((model) => model.name),
				},
			});
		}

		const {name, fields} = models[0];
		const options: Parameters<MongoCollectionInterface['find']>[1] = {
			projection: buildProjection(fields),
		};

		if (sorts && sorts.length) {
			options.sort = sorts.map((sort) => [
				toMongoPath(sort.path),
				sort.ascending ? 1 : -1,
			]);
		}

		if (offset) {
			const {start, limit} = readOffset(offset);

			// a limit of 0 is no limit to mongo
			if (limit === 0) {
				return [];
			}

			options.skip = start;
			options.limit = limit;
		}

		const rows = await this.getCollection(name)
			.find(buildFilter(request.where, fields), options)
			.toArray();

		return rows.map((row) => fitRow(row, fields));
	}

	async update(
		ctx: ContextSecurityInterface,
		request: RequestUpdate,
	): Promise<AdapterT['structure'][]> {
		const {name, fields} = request.model;
		const collection = this.getCollection(name);
		const filter = buildFilter(request.where, fields);

		// the change can touch what the filter looks for, so I hold on to the ids to find
		// the rows again
		const matched = await collection
			.find(filter, {
				projection: {
					_id: 1,
				},
			})
			.toArray();
		const byId = {
			_id: {
				$in: matched.map((row) => row['_id']),
			},
		};
		const changes = buildChanges(request.params[0], fields);

		if (matched.length && Object.keys(changes).length) {
			// both, in case a row stopped matching in the meantime
			await collection.updateMany(
				{
					$and: [byId, filter],
				},
				{
					$set: changes,
				},
			);
		}

		const rows = await collection
			.find(byId, {
				projection: buildProjection(fields),
			})
			.toArray();

		return rows.map((row) => fitRow(row, fields));
	}

	async delete(
		ctx: ContextSecurityInterface,
		request: RequestDelete,
	): Promise<number> {
		const {name, fields} = request.model;
		const res = await this.getCollection(name).deleteMany(
			buildFilter(request.where, fields),
		);

		return res.deletedCount;
	}
}
