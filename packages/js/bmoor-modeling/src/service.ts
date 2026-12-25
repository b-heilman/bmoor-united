import {create} from '@bmoor/error';
import type {
	SchemaInterface,
	TypingReference,
	ValidatorInterface,
} from '@bmoor/schema';

import type {ModelInterface} from './model.interface.ts';
import type {
	ServiceExternalGenerics,
	ServiceHooks,
	ServiceInterface,
	ServiceInternalGenerics,
	ServiceSettings,
	ServiceStorageGenerics,
	ServiceUpdateDelta,
} from './service.interface.ts';
import type {ServiceContextInterface} from './service/context.interface.ts';
import {loadJoins} from './service/join.ts';
import type {ServiceSelectActionType} from './service/select.interface.ts';
import {
	buildRead,
	fromExternalSelect,
	getStorageModel,
	idWhere,
	refWhere,
} from './service/select.ts';

// checks every item and throws once with all of the errors, each naming its field
async function validateAll(
	validator: ValidatorInterface,
	schema: SchemaInterface,
	content: object[],
): Promise<void> {
	const results = await Promise.all(
		content.map((datum) => validator.validateSchema(schema, datum)),
	);
	const errors = results.flat();

	if (errors.length) {
		throw create('validation failed', {
			code: 'BM_MODELING_VALIDATION',
			status: 400,
			context: {
				schema: schema.getReference(),
				errors,
			},
		});
	}
}

export class Service<
	InternalT extends ServiceInternalGenerics = ServiceInternalGenerics,
	ExternalT extends ServiceExternalGenerics = ServiceExternalGenerics,
	StorageT extends ServiceStorageGenerics = ServiceStorageGenerics,
> implements ServiceInterface<InternalT, ExternalT, StorageT> {
	hooks: ServiceHooks<InternalT>;
	model: ModelInterface<InternalT, ExternalT, StorageT>;
	settings: ServiceSettings<InternalT, StorageT>;

	constructor(
		model: ModelInterface<InternalT, ExternalT, StorageT>,
		settings: ServiceSettings<InternalT, StorageT>,
		hooks?: ServiceHooks<InternalT>,
	) {
		this.hooks = hooks || {};
		this.model = model;
		this.settings = settings;
	}

	getSelectActionTypes(): Record<
		ServiceSelectActionType,
		TypingReference
	> {
		return Object.entries(this.settings.actions || {}).reduce(
			(agg, [actionName, actionInfo]) => {
				agg[actionName] = actionInfo.type;

				return agg;
			},
			{},
		);
	}

	getModel(): ModelInterface<InternalT, ExternalT, StorageT> {
		return this.model;
	}

	onCreate(
		ctx: ServiceContextInterface,
		obj: InternalT['structure'],
	): InternalT['structure'] {
		this.model.onCreate(obj);

		if (this.hooks.onCreate) {
			this.hooks.onCreate(ctx, obj);
		}

		return obj;
	}

	onRead(
		ctx: ServiceContextInterface,
		obj: InternalT['structure'],
	): InternalT['structure'] {
		this.model.onRead(obj);

		if (this.hooks.onRead) {
			this.hooks.onRead(ctx, obj);
		}

		return obj;
	}

	onDeflate(
		ctx: ServiceContextInterface,
		obj: InternalT['structure'],
	): InternalT['structure'] {
		this.model.onDeflate(obj);

		if (this.hooks.onDeflate) {
			this.hooks.onDeflate(ctx, obj);
		}

		return obj;
	}

	deflate(
		ctx: ServiceContextInterface,
		obj: InternalT['structure'],
	): StorageT['structure'] {
		this.onDeflate(ctx, obj);

		return this.model.deflate(obj);
	}

	async read(
		ctx: ServiceContextInterface,
		ids: InternalT['reference'] | InternalT['reference'][],
	): Promise<InternalT['structure'][]> {
		const model = this.getModel();

		let list = null;
		if (Array.isArray(ids)) {
			list = ids;
		} else {
			list = [ids];
		}

		let rtn = [];
		// an empty in isn't valid for most storage, and there's nothing to find anyway
		if (list.length) {
			const res = await this.settings.adapter.read(ctx, {
				select: {
					models: [getStorageModel(model)],
				},
				where: idWhere(model, list, (datum) => this.deflate(ctx, datum)),
			});

			rtn = res.map((datum) =>
				this.onRead(ctx, this.model.fromDeflated(datum)),
			);

			if (this.settings.controller) {
				rtn = await this.settings.controller.canRead(ctx, rtn, this);
			}
		}

		return rtn;
	}

	async delete(
		ctx: ServiceContextInterface,
		ids: InternalT['reference'][],
	): Promise<InternalT['structure'][]> {
		const model = this.getModel();
		const filtered = this.settings.controller
			? await this.settings.controller.canDelete(ctx, ids, this)
			: ids;
		const datums = await this.read(ctx, filtered);

		const count = await this.settings.adapter.delete(
			ctx,
			{
				model: getStorageModel(model),
				// only what the controller allowed gets deleted
				where: idWhere(model, filtered, (datum) =>
					this.deflate(ctx, datum),
				),
			},
			// filtered.map((ref) => this.deflate(ctx, ref)),
		);

		if (count !== datums.length) {
			// TODO: do i care?
		}

		return datums;
	}

	onUpdate(
		ctx: ServiceContextInterface,
		obj: InternalT['structure'],
	): InternalT['structure'] {
		this.model.onUpdate(obj);

		if (this.hooks.onUpdate) {
			this.hooks.onUpdate(ctx, obj);
		}

		return obj;
	}

	onInflate(
		ctx: ServiceContextInterface,
		obj: InternalT['structure'],
	): InternalT['structure'] {
		this.model.onInflate(obj);

		if (this.hooks.onInflate) {
			this.hooks.onInflate(ctx, obj);
		}

		return obj;
	}

	inflate(
		ctx: ServiceContextInterface,
		obj: InternalT['structure'],
	): ExternalT['structure'] {
		this.onInflate(ctx, obj);

		return this.model.inflate(obj);
	}

	async externalRead(
		ctx: ServiceContextInterface,
		ids: ExternalT['reference'] | ExternalT['reference'][],
	): Promise<ExternalT['structure'][]> {
		let list = null;
		if (Array.isArray(ids)) {
			list = ids;
		} else {
			list = [ids];
		}

		return (
			await this.read(
				ctx,
				list.map((datum) => this.model.fromInflated(datum)),
			)
		).map((datum) => this.inflate(ctx, datum));
	}

	async externalDelete(
		ctx: ServiceContextInterface,
		ids: ExternalT['reference'][],
	): Promise<ExternalT['structure'][]> {
		return (
			await this.delete(
				ctx,
				ids.map((datum) => this.model.fromInflated(datum)),
			)
		).map((datum) => this.inflate(ctx, datum));
	}

	async create(
		ctx: ServiceContextInterface,
		content: ExternalT['structure'][],
	): Promise<ExternalT['structure'][]> {
		const model = this.getModel();
		const internal = content.map((datum) => this.onCreate(ctx, datum));

		const validator = this.settings.validator;
		if (validator) {
			await validateAll(validator, this.model, internal);
		}

		const allowed = this.settings.controller
			? await this.settings.controller.canCreate(ctx, internal, this)
			: internal;

		const res = await this.settings.adapter.create(ctx, {
			model: getStorageModel(model),
			params: allowed.map((datum) => {
				return model.implodeStorage(this.deflate(ctx, datum));
			}),
		});

		return res.map((datum) =>
			this.onRead(ctx, this.model.fromDeflated(datum)),
		);
	}

	async externalCreate(
		ctx: ServiceContextInterface,
		content: ExternalT['structure'][],
	): Promise<ExternalT['structure'][]> {
		const internal = content.map((datum) =>
			this.model.fromInflated(datum),
		);

		const rtn = await this.create(ctx, internal);

		return rtn.map((datum) => this.inflate(ctx, datum));
	}

	async select(
		ctx: ServiceContextInterface,
		query: InternalT['select'],
	): Promise<InternalT['structure'][]> {
		const model = this.getModel();

		// actions with a fn run here on the results, the rest are passed to the adapter
		const adapterActions = {};
		const serviceActions = [];
		if (this.settings.actions && query.actions) {
			for (const [type, cmd] of Object.entries(query.actions)) {
				const info = this.settings.actions[type];

				if (info && (!info.isAllowed || info.isAllowed(cmd))) {
					if (info.fn) {
						serviceActions.push({
							fn: info.fn,
							cmd,
						});
					} else {
						adapterActions[type] = cmd;
					}
				}
			}
		}

		let storageParams = {};
		if (query.params) {
			storageParams = model.implodeStorage(
				this.deflate(ctx, query.params),
			);
		}

		const res = await this.settings.adapter.read(
			ctx,
			buildRead(model, query, storageParams, (datum) =>
				this.deflate(ctx, datum),
			),
			adapterActions,
		);

		let rtn = res.map((datum) =>
			this.onRead(ctx, this.model.fromDeflated(datum)),
		);

		if (this.settings.controller) {
			rtn = await this.settings.controller.canRead(ctx, rtn, this);
		}

		for (const action of serviceActions) {
			rtn = action.fn(rtn, action.cmd);
		}

		if (query.joins) {
			const attach = await loadJoins(
				ctx,
				this.model,
				rtn,
				query.joins,
				false,
			);

			attach(rtn);
		}

		return rtn;
	}

	async externalSelect(
		ctx: ServiceContextInterface,
		query: ExternalT['select'],
	): Promise<ExternalT['structure'][]> {
		const records = await this.select(
			ctx,
			fromExternalSelect(this.model, query),
		);
		const attach = await loadJoins(
			ctx,
			this.model,
			records,
			query.joins,
			true,
		);
		const rtn = records.map((datum) => this.inflate(ctx, datum));

		attach(rtn);

		return rtn;
	}

	async update(
		ctx: ServiceContextInterface,
		content: ServiceUpdateDelta<InternalT>[],
	): Promise<InternalT['structure'][]> {
		const model = this.getModel();
		const incoming = content.map((change) => {
			change.delta = this.onUpdate(ctx, change.delta);

			return change;
		});

		content = this.settings.controller
			? await this.settings.controller.canUpdate(ctx, incoming, this)
			: incoming;

		const validator = this.settings.validator;
		const updateSchema = this.settings.updateSchema;
		if (validator && updateSchema) {
			await validateAll(
				validator,
				updateSchema,
				content.map(({delta}) => delta),
			);
		}

		const rtn = await Promise.all(
			content.map((change) =>
				this.settings.adapter.update(ctx, {
					model: getStorageModel(model),
					params: [model.implodeStorage(this.deflate(ctx, change.delta))],
					where: refWhere(model, change.ref, (datum) =>
						this.deflate(ctx, datum),
					),
				}),
			),
		);

		return rtn.flat().map((datum) => this.model.fromDeflated(datum));
	}

	async externalUpdate(
		ctx: ServiceContextInterface,
		content: ServiceUpdateDelta<ExternalT>[],
	): Promise<ExternalT['structure'][]> {
		return (
			await this.update(
				ctx,
				content.map(({ref, delta}) => ({
					ref: this.model.fromInflated(ref),
					delta: this.model.fromInflated(delta),
				})),
			)
		).map((datum) => this.inflate(ctx, datum));
	}
}
