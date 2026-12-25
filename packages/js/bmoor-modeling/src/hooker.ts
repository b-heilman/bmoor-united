import {HookInterface, HookReference} from './hook.interface.ts';
import {HookerInterface} from './hooker.interface.ts';
import {getNow} from './timestamp.ts';

export class Hooker implements HookerInterface {
	index: Record<HookReference, HookInterface>;

	constructor(types: Record<HookReference, HookInterface> = {}) {
		this.index = types;
	}

	clear() {
		this.index = {};
	}

	define(types: Record<HookReference, HookInterface>) {
		this.index = {...this.index, ...types};
	}

	addHook(type: HookReference, info: HookInterface) {
		this.index[type] = info;
	}

	getHook(type: HookReference): HookInterface {
		return this.index[type];
	}
}

export const hooks = new Hooker({
	createTimestamp: {
		onCreate: (_, args, field) => getNow(field.getType()),
	},
	updateTimestamp: {
		onUpdate: (_, args, field) => getNow(field.getType()),
	},
	changeTimestamp: {
		onCreate: (_, args, field) => getNow(field.getType()),
		onUpdate: (_, args, field) => getNow(field.getType()),
	},
	readTimestamp: {
		onRead: (_, args, field) => getNow(field.getType()),
	},
});
