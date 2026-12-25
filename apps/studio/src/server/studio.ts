import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';

import {FileAdapter, LocalStore} from '@bmoor/adapter-file';
import {Context} from '@bmoor/context';
import {create} from '@bmoor/error';
import {load} from '@bmoor/graph-compute';
import type {GraphComputeJSON} from '@bmoor/graph-compute';
import {EnvironmentContext, Service, hooks, types} from '@bmoor/modeling';
import type {
	Model,
	ModelJSON,
	ServiceContextInterface,
} from '@bmoor/modeling';

import {
	buildEnvironment,
	buildGraphql,
	buildModel,
	buildView,
} from './environment.ts';
import type {Environment, GraphqlApi} from './environment.ts';
import type {
	StudioGraph,
	StudioRecordRef,
	StudioState,
} from './studio.interface.ts';

function buildContext(env: EnvironmentContext): ServiceContextInterface {
	return Object.assign(new Context({}), {
		getEnv() {
			return env;
		},
	});
}

// nothing there gets a null, or an empty list when that's what it is
function emptyPath(root: StudioRecordRef, path: string): void {
	const parts = path.split('.');
	let target = root;

	for (let i = 0, c = parts.length; i < c; i++) {
		const name = parts[i].replace(/(\[\])+$/, '');
		const isMissing = target[name] === undefined || target[name] === null;

		if (name !== parts[i]) {
			if (isMissing) {
				target[name] = [];
			}

			// the items are fine the way they are
			return;
		} else if (i === c - 1) {
			if (isMissing) {
				target[name] = null;
			}
		} else {
			if (isMissing) {
				target[name] = {};
			}

			target = <StudioRecordRef>target[name];
		}
	}
}

// the studio's own models, one definition per record
function buildStore(reference: string, adapter: FileAdapter): Service {
	return new Service(
		buildModel({
			reference,
			info: {
				reference: {
					type: 'string',
					primary: true,
				},
				definition: {
					type: 'json',
				},
			},
			structure: {
				reference: 'reference',
				definition: 'definition',
			},
		}),
		{
			adapter,
		},
	);
}

// models and graphs go in one folder, the records of the models in another.  All of it is
// json, so it can be committed
export class Studio {
	models: Service;
	graphs: Service;
	records: FileAdapter;
	ctx: ServiceContextInterface; // for the two above
	current: Environment;
	graphql: GraphqlApi;
	queue: Promise<unknown>;

	constructor(folder: string) {
		const definitions = new FileAdapter({
			store: new LocalStore(join(folder, 'definitions')),
		});

		this.models = buildStore('model', definitions);
		this.graphs = buildStore('graph', definitions);
		this.records = new FileAdapter({
			store: new LocalStore(join(folder, 'records')),
		});
		this.ctx = buildContext(new EnvironmentContext(types));
		this.queue = Promise.resolve();
	}

	async readDefinitions(): Promise<ModelJSON[]> {
		const rows = <{definition: ModelJSON}[]>await this.models.select(
			this.ctx,
			{
				sort: [
					{
						path: 'reference',
						ascending: true,
					},
				],
			},
		);

		return rows.map(({definition}) => definition);
	}

	setCurrent(current: Environment): void {
		this.current = current;
		this.graphql = buildGraphql(current.env);
	}

	async load(): Promise<void> {
		this.setCurrent(
			buildEnvironment(await this.readDefinitions(), this.records),
		);
	}

	// two changes at once would each build on models without the other's
	inOrder<T>(fn: () => Promise<T>): Promise<T> {
		const rtn = this.queue.then(fn);

		this.queue = rtn.catch(() => null);

		return rtn;
	}

	async getState(): Promise<StudioState> {
		const graphs = <{reference: string}[]>await this.graphs.select(
			this.ctx,
			{
				sort: [
					{
						path: 'reference',
						ascending: true,
					},
				],
			},
		);

		return {
			models: await this.readDefinitions(),
			graphs: graphs.map(({reference}) => reference),
			types: Object.keys(types.index),
			hooks: Object.keys(hooks.index),
			warnings: this.current.warnings,
			graphql: {
				schema: this.graphql.schema,
				error: this.graphql.error,
			},
		};
	}

	async saveDefinition(
		service: Service,
		reference: string,
		definition: object,
	): Promise<void> {
		const existing = await service.read(this.ctx, {reference});

		if (existing.length) {
			await service.update(this.ctx, [
				{
					ref: {reference},
					delta: {definition},
				},
			]);
		} else {
			await service.create(this.ctx, [
				{
					reference,
					definition,
				},
			]);
		}
	}

	// only saved once everything is fine with it, the records included
	saveModel(reference: string, definition: ModelJSON): Promise<void> {
		return this.inOrder(async () => {
			const model = buildModel(definition);

			if (model.getReference() !== reference) {
				throw create('a model can not be renamed', {
					code: 'STUDIO_RENAME',
					status: 400,
					context: {
						from: reference,
						to: model.getReference(),
					},
				});
			}

			const others = (await this.readDefinitions()).filter(
				(json) => json.reference !== reference,
			);
			const next = buildEnvironment(
				others.concat(definition),
				this.records,
			);

			await this.records.install(
				next.env.getService(reference).getModel(),
			);
			await this.saveDefinition(this.models, reference, definition);

			this.setCurrent(next);
		});
	}

	// the records stay, so adding the model again brings them back
	removeModel(reference: string): Promise<void> {
		return this.inOrder(async () => {
			const next = buildEnvironment(
				(await this.readDefinitions()).filter(
					(json) => json.reference !== reference,
				),
				this.records,
			);

			await this.models.delete(this.ctx, [{reference}]);

			this.setCurrent(next);
		});
	}

	getService(reference: string): Service {
		const service = <Service>this.current.env.getService(reference);

		if (service) {
			return service;
		} else {
			throw create('unknown model', {
				code: 'STUDIO_UNKNOWN_MODEL',
				status: 404,
				context: {
					reference,
				},
			});
		}
	}

	getView(reference: string): Model {
		return buildView(
			(<Model>this.getService(reference).getModel()).settings,
		);
	}

	getContext(): ServiceContextInterface {
		return buildContext(this.current.env);
	}

	// a ref with a missing field would match everything that doesn't have it either
	checkRef(service: Service, ref: StudioRecordRef): void {
		for (const field of service.getModel().getPrimaryFields()) {
			const value = ref ? field.read(ref) : null;

			if (value === undefined || value === null) {
				throw create('record needs its primary fields', {
					code: 'STUDIO_NO_PRIMARY',
					status: 400,
					context: {
						field: field.getReference(),
					},
				});
			}
		}
	}

	async getRecords(reference: string): Promise<object[]> {
		const view = this.getView(reference);
		const records = await this.getService(reference).select(
			this.getContext(),
			{},
		);

		return records.map((record) => <object>view.inflate(record));
	}

	createRecord(reference: string, record: object): Promise<object[]> {
		return this.inOrder(async () => {
			const service = this.getService(reference);
			const view = this.getView(reference);
			const ref = <StudioRecordRef>view.fromInflated(record);

			this.checkRef(service, ref);

			// a file doesn't stop duplicates by itself
			if ((await service.read(this.getContext(), ref)).length) {
				throw create('a record with that primary already exists', {
					code: 'STUDIO_DUPLICATE',
					status: 409,
				});
			}

			return (await service.create(this.getContext(), [ref])).map(
				(created) => <object>view.inflate(created),
			);
		});
	}

	// the whole record, so what isn't in there anymore gets emptied
	replaceRecord(
		reference: string,
		outsideRef: StudioRecordRef,
		outsideRecord: object,
	): Promise<object[]> {
		return this.inOrder(async () => {
			const service = this.getService(reference);
			const model = service.getModel();
			const view = this.getView(reference);
			const ref = <StudioRecordRef>view.fromInflated(outsideRef);
			const record = <object>view.fromInflated(outsideRecord);

			this.checkRef(service, ref);
			this.checkRef(service, <StudioRecordRef>record);

			// an update can't be checked by the service, it doesn't know it has everything
			const errors = await this.current.validator.validateSchema(
				model,
				record,
			);

			if (errors.length) {
				throw create('validation failed', {
					code: 'STUDIO_VALIDATION',
					status: 400,
					context: {
						errors,
					},
				});
			}

			for (const field of model.getPrimaryFields()) {
				if (
					!isDeepStrictEqual(
						field.read(ref),
						field.read(<StudioRecordRef>record),
					)
				) {
					throw create('primary fields can not change', {
						code: 'STUDIO_PRIMARY_CHANGED',
						status: 400,
						context: {
							field: field.getReference(),
						},
					});
				}
			}

			const delta = structuredClone(<StudioRecordRef>record);
			for (const field of model.getFields()) {
				emptyPath(delta, field.getPath());
			}

			const updated = await service.update(this.getContext(), [
				{
					ref,
					delta,
				},
			]);

			return updated.map((datum) => <object>view.inflate(datum));
		});
	}

	removeRecord(
		reference: string,
		outsideRef: StudioRecordRef,
	): Promise<object[]> {
		return this.inOrder(async () => {
			const service = this.getService(reference);
			const view = this.getView(reference);
			const ref = <StudioRecordRef>view.fromInflated(outsideRef);

			this.checkRef(service, ref);

			return (await service.delete(this.getContext(), [ref])).map(
				(removed) => <object>view.inflate(removed),
			);
		});
	}

	async getGraph(reference: string): Promise<StudioGraph> {
		const [row] = <{definition: GraphComputeJSON}[]>(
			await this.graphs.read(this.ctx, {reference})
		);

		if (row) {
			return {
				reference,
				graph: row.definition,
			};
		} else {
			throw create('unknown graph', {
				code: 'STUDIO_UNKNOWN_GRAPH',
				status: 404,
				context: {
					reference,
				},
			});
		}
	}

	saveGraph(reference: string, graph: GraphComputeJSON): Promise<void> {
		return this.inOrder(async () => {
			if (!graph || !Array.isArray(graph.intervals) || !graph.sections) {
				throw create('not a graph', {
					code: 'STUDIO_NOT_A_GRAPH',
					status: 400,
				});
			}

			// through the library, that finds what's wrong with it
			let clean = null;
			try {
				clean = load(new Context({}), graph).toJSON();
			} catch (ex) {
				throw create('graph does not load', {
					code: 'STUDIO_GRAPH',
					status: 400,
					context: {
						reason: (<Error>ex).message,
					},
				});
			}

			await this.saveDefinition(this.graphs, reference, clean);
		});
	}

	removeGraph(reference: string): Promise<void> {
		return this.inOrder(async () => {
			await this.graphs.delete(this.ctx, [{reference}]);
		});
	}

	async runGraphql(
		query: string,
		variables: Record<string, unknown>,
	): Promise<object> {
		if (this.graphql.server) {
			const {body} = await this.graphql.server.executeOperation(
				{
					query,
					variables,
				},
				{
					contextValue: this.getContext(),
				},
			);

			if (body.kind === 'single') {
				return body.singleResult;
			} else {
				return body.initialResult;
			}
		} else {
			throw create('graphql is not available', {
				code: 'STUDIO_NO_GRAPHQL',
				status: 400,
				context: {
					reason: this.graphql.error,
				},
			});
		}
	}
}
