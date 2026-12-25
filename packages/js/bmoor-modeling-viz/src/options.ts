import type {HookRegister} from '@bmoor/modeling';
import type {FieldNeed, RelationshipJSON} from '@bmoor/schema';

// a select only knows text, these turn it back into what the models use.  An empty one is
// the default, so that's undefined
export function toNeed(values: string[]): FieldNeed[] {
	return values.map((value) => <FieldNeed>(value || undefined));
}

export function toRelationshipType(
	value: string,
): RelationshipJSON['type'] {
	return <RelationshipJSON['type']>value;
}

// only the name of a hook fits in a select, with args or functions it's custom
export function getHookName(hook: HookRegister): {
	name: string;
	isCustom: boolean;
} {
	if (!hook) {
		return {
			name: '',
			isCustom: false,
		};
	} else if (typeof hook === 'string') {
		return {
			name: hook,
			isCustom: false,
		};
	} else if ('ref' in hook) {
		return {
			name: <string>hook.ref,
			isCustom: true,
		};
	} else {
		return {
			name: 'custom',
			isCustom: true,
		};
	}
}
