import type {FieldType} from '@bmoor/schema';

import type {
	ConvertFn,
	ConveterInterface,
} from '../converter.interface.ts';
import type {HookInterface, HookReference} from '../hook.interface.ts';
import type {HookerInterface} from '../hooker.interface.ts';
import {types} from '../typing.ts';
import type {
	ModelContextInterface,
	ModelTyping,
} from './context.interface.ts';

export class ModelContext implements ModelContextInterface {
	hooker: HookerInterface;
	converter: ConveterInterface;
	typing: ModelTyping;

	constructor(
		hooker: HookerInterface,
		converter: ConveterInterface,
		typing?: ModelTyping,
	) {
		this.setHooker(hooker);
		this.setConverter(converter);
		this.setTyping(typing || types);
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

	setTyping(typing: ModelTyping) {
		this.typing = typing;
	}

	getTyping(): ModelTyping {
		return this.typing;
	}
}
