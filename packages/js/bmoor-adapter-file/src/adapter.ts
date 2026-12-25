import {basename} from 'node:path';

import {MemoryAdapter} from '@bmoor/adapter-memory';
import type {ContextSecurityInterface} from '@bmoor/context';
import {create} from '@bmoor/error';
import {fitRow, getStorageModel} from '@bmoor/modeling';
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

import type {FileAdapterSettings} from './adapter.interface.ts';
import type {LoaderInterface, LoaderTable} from './loader.interface.ts';
import {CsvLoader} from './loader/csv.ts';
import {JsonLoader} from './loader/json.ts';
import {ParquetLoader} from './loader/parquet.ts';

type ModelRequest = RequestDelete['model'];

// one file per model.  Every call loads the file into a memory adapter and runs there, a
// write then saves the whole file again
export class FileAdapter<
	AdapterT extends ServiceAdapterGenerics = ServiceAdapterGenerics,
> implements ServiceAdapterInterface<AdapterT> {
	settings: FileAdapterSettings;
	loaders: Record<string, LoaderInterface>;
	queues: Map<string, Promise<unknown>>;

	constructor(settings: FileAdapterSettings) {
		this.settings = settings;
		this.loaders = Object.assign(
			{
				csv: new CsvLoader(),
				json: new JsonLoader(),
				parquet: new ParquetLoader(),
			},
			settings.loaders,
		);
		this.queues = new Map();
	}

	getPath(name: string): string {
		const files = this.settings.files || {};

		// a reference can have a / in it, that shouldn't become a folder
		return (
			files[name] ||
			encodeURIComponent(name) + '.' + (this.settings.extension || 'json')
		);
	}

	getLoader(path: string): LoaderInterface {
		const parts = basename(path).toLowerCase().split('.').slice(1);

		// the longest extension wins, so csv.gz isn't mistaken for a gz
		for (let i = 0, c = parts.length; i < c; i++) {
			const extension = parts.slice(i).join('.');

			if (extension in this.loaders) {
				return this.loaders[extension];
			}
		}

		throw create('no loader for file extension', {
			code: 'BM_ADAPTER_FILE_EXTENSION',
			context: {
				path,
				known: Object.keys(this.loaders),
			},
		});
	}

	async load(
		path: string,
		fields: RequestField[],
	): Promise<{table: LoaderTable; content: Uint8Array; version: string}> {
		const loader = this.getLoader(path);
		const file = await this.settings.store.read(path);

		if (file) {
			const table = await loader.parse(file.content, fields);

			return {
				table: {
					rows: table.rows.map((row) => fitRow(row, fields)),
					source: table.source,
				},
				content: file.content,
				version: file.version,
			};
		} else {
			return {
				table: {
					rows: [],
				},
				content: null,
				version: null,
			};
		}
	}

	async tryChange<T>(
		model: ModelRequest,
		fn: (memory: MemoryAdapter<AdapterT>) => Promise<T>,
		isChanged: (res: T) => boolean,
	): Promise<T> {
		const {store, retries} = this.settings;
		const path = this.getPath(model.name);
		const fields = model.fields || [];
		const attempts = 1 + (retries === undefined ? 5 : retries);

		for (let i = 0; i < attempts; i++) {
			// always from a fresh read, or I'd undo what the other process wrote
			const {table, content, version} = await this.load(path, fields);
			const memory = new MemoryAdapter<AdapterT>({
				[model.name]: table.rows,
			});
			const res = await fn(memory);

			let saved = true;
			if (isChanged(res)) {
				const changed = await this.getLoader(path).serialize(
					{
						rows: memory
							.getRows(model.name)
							.map((row) => fitRow(row, fields)),
						source: table.source,
					},
					fields,
				);

				if (!content || Buffer.compare(content, changed) !== 0) {
					saved = await store.write(path, changed, version);
				}
			}

			if (saved) {
				return res;
			}
		}

		throw create('file kept changing', {
			code: 'BM_ADAPTER_FILE_CONFLICT',
			context: {
				path,
				attempts,
			},
		});
	}

	// one change at a time per file, a service sends its updates all at once
	change<T>(
		model: ModelRequest,
		fn: (memory: MemoryAdapter<AdapterT>) => Promise<T>,
		isChanged: (res: T) => boolean,
	): Promise<T> {
		const previous = this.queues.get(model.name) || Promise.resolve();
		const rtn = previous.then(() => this.tryChange(model, fn, isChanged));

		// a failed change shouldn't stop the ones behind it
		this.queues.set(
			model.name,
			rtn.catch(() => null),
		);

		return rtn;
	}

	// saves the rows that are there the way the model wants them now, or a file without any
	async install(model: ModelInterface): Promise<void> {
		await this.change(
			getStorageModel(model),
			async () => null,
			() => true,
		);
	}

	async create(
		ctx: ContextSecurityInterface,
		request: RequestCreate,
	): Promise<AdapterT['reference'][]> {
		return this.change(
			request.model,
			(memory) => memory.create(ctx, request),
			(res) => res.length > 0,
		);
	}

	async read(
		ctx: ContextSecurityInterface,
		request: RequestRead,
		actions?: ServiceSelectActionsType,
	): Promise<AdapterT['structure'][]> {
		const model = request.select.models[0];
		const {table} = await this.load(
			this.getPath(model.name),
			model.fields,
		);
		const memory = new MemoryAdapter<AdapterT>({
			[model.name]: table.rows,
		});

		return memory.read(ctx, request, actions);
	}

	async update(
		ctx: ContextSecurityInterface,
		request: RequestUpdate,
	): Promise<AdapterT['structure'][]> {
		return this.change(
			request.model,
			(memory) => memory.update(ctx, request),
			(res) => res.length > 0,
		);
	}

	async delete(
		ctx: ContextSecurityInterface,
		request: RequestDelete,
	): Promise<number> {
		return this.change(
			request.model,
			(memory) => memory.delete(ctx, request),
			(res) => res > 0,
		);
	}
}
