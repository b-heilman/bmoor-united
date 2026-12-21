import {DictionaryInterface, SchemaReference} from '@bmoor/schema';

import type {ServiceInterface} from '../service.interface.ts';
import type {ModelingTypingAlias} from '../typing.interface.ts';

export interface EnvironmentContextInterface extends DictionaryInterface<ModelingTypingAlias> {
	addService(service: ServiceInterface);
	getService(ref: SchemaReference): ServiceInterface;
}
