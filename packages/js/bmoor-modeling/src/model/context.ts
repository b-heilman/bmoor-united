import {FieldType} from '@bmoor/schema';

import type {
	ConvertFn,
	ConveterInterface,
} from '../converter.interface.ts';
import type {HookInterface, HookReference} from '../hook.interface.ts';
import type {HookerInterface} from '../hooker.interface.ts';
import type {ModelContextInterface} from './context.interface.ts';

export class ModelContext implements ModelContextInterface {
	hooker: HookerInterface;
	converter: ConveterInterface;

	constructor(hooker: HookerInterface, converter: ConveterInterface) {
		this.setHooker(hooker);
		this.setConverter(converter);
	}

	setHooker(hooker: HookerInterface) {
		this.hooker = hooker;
	}

	getHook(ref: HookReference): HookInterface {
		return this.hooker.getHook(ref);
	}

	setConverter(converter: ConveterInterface) {
		this.converter = converter;
	}

	getConverter(from: FieldType, to: FieldType): ConvertFn {
		return this.converter.getConverter(from, to);
	}
}
