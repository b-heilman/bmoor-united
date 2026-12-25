import type {FieldType, TypingInterface} from '@bmoor/schema';

import type {ConvertFn} from '../converter.interface.ts';
import type {HookInterface, HookReference} from '../hook.interface.ts';

// models only look types up, so any kind of alias is fine
export type ModelTyping = Pick<TypingInterface, 'getType'>;

// naming moved to the environment (a Dictionary), this is just what models need to run
export interface ModelContextInterface {
	getHook(ref: HookReference): HookInterface;

	getConverter(from: FieldType, to: FieldType): ConvertFn;

	getTyping(): ModelTyping;
}
