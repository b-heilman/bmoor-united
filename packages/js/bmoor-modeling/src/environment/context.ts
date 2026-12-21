import {Dictionary, SchemaReference, TypingInterface} from '@bmoor/schema';

import type {ServiceInterface} from '../service.interface.ts';
import type {ModelingTypingAlias} from '../typing.interface.ts';
import type {EnvironmentContextInterface} from './context.interface.ts';

// a dictionary of every model, plus the services that run them
export class EnvironmentContext
	extends Dictionary<ModelingTypingAlias>
	implements EnvironmentContextInterface
{
	services: Record<SchemaReference, ServiceInterface>;

	constructor(typing: TypingInterface<ModelingTypingAlias>) {
		super(typing);

		this.services = {};
	}

	addService(service: ServiceInterface) {
		const model = service.getModel();

		this.services[model.getReference()] = service;

		this.addSchema(model);
	}

	getService(ref: SchemaReference): ServiceInterface {
		return this.services[ref];
	}
}
