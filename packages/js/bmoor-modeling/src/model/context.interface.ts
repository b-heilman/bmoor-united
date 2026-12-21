import type {FieldType} from '@bmoor/schema';

import type {ConvertFn} from '../converter.interface.ts';
import type {HookInterface, HookReference} from '../hook.interface.ts';

// typing and naming moved to the environment (a Dictionary), this is just what models
// need to run
export interface ModelContextInterface {
	getHook(ref: HookReference): HookInterface;

	getConverter(from: FieldType, to: FieldType): ConvertFn;
}
