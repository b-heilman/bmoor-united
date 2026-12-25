import {types as oldTypes} from '@bmoor/schema';

import type {ModelingTypingAlias} from './typing.interface.ts';

export const types = oldTypes.extend<ModelingTypingAlias>({
	string: {
		graphql: 'String',
	},
	number: {
		graphql: 'Float',
	},
	int: {
		graphql: 'Int',
	},
	// only for fields that keep them on the outside, an Int is too small for ms
	timestamp_ms: {
		graphql: 'Float',
	},
	timestamp_s: {
		graphql: 'Float',
	},
	datetime: {
		graphql: 'String',
	},
	float: {
		graphql: 'Float',
	},
	boolean: {
		graphql: 'Boolean',
	},
	// graphql has no open ended object, so these go out as a custom scalar
	object: {
		graphql: 'JSON',
	},
	json: {
		graphql: 'JSON',
	},
});
