import {
	ContextualError,
	ErrorContext,
	InvocationContext,
	wrapError,
} from '@bmoor/error';

import type {
	ContextSecurityInterface,
	ContextSettings,
	EnvVariable,
	FeatureFlag,
} from './context.interface.ts';

export class Context implements ContextSecurityInterface {
	error?: ContextualError;
	errorIsStub = false;
	settings: ContextSettings;

	permissionDex: Map<string, boolean | string>;

	constructor(settings: ContextSettings) {
		this.permissionDex = null;

		this.settings = settings;
	}

	hasPermission(permission: string) {
		if (!this.permissionDex) {
			// lazy load this
			this.permissionDex = new Map<string, boolean>(
				(this.settings.permissions || []).map((permission) => [
					permission,
					true,
				]),
			);
		}
		return this.permissionDex.has(permission);
	}

	async hasClaim(/*claim: string*/) {
		return false;
	}

	hasFlag(featureFlag: FeatureFlag): boolean {
		if (this.settings.flags && featureFlag in this.settings.flags) {
			return !!this.settings.flags[featureFlag];
		} else {
			return false;
		}
	}

	getFlag(featureFlag: FeatureFlag): string {
		const flag = this.settings.flags?.[featureFlag];

		if (flag) {
			if (typeof flag === 'boolean') {
				return 'ok';
			} else {
				return flag;
			}
		} else {
			return null;
		}
	}

	getVariable(envVar: EnvVariable) {
		const variables = this.settings.variables;

		// falsy values like 0 and false are still set
		if (variables && envVar in variables) {
			return variables[envVar];
		} else {
			return null;
		}
	}

	log(...args) {
		if (!this.hasFlag('silent')) {
			console.log(...args);
		}
	}

	setError(error: Error | ContextualError, settings?: ErrorContext) {
		if (!this.error) {
			this.error = wrapError(error);
		} else if (this.errorIsStub) {
			// context showed up before the real error did, so carry it over
			const real = wrapError(error);

			real.contexts = real.contexts.concat(this.error.contexts);

			if (!real.invocation && this.error.invocation) {
				real.setInvocation(this.error.invocation);
			}

			this.error = real;
		}

		this.errorIsStub = false;

		if (settings) {
			this.addErrorContext(settings);
		}

		return this;
	}

	setErrorInvocation(invocation: InvocationContext) {
		if (!this.error) {
			this.error = new ContextualError(new Error('invocated stub error'));
			this.errorIsStub = true;
		}

		this.error.setInvocation(invocation);

		return this;
	}

	addErrorContext(settings: ErrorContext) {
		if (!this.error) {
			this.error = new ContextualError(new Error('context stub error'));
			this.errorIsStub = true;
		}

		this.error.addContext(settings);

		return this;
	}

	close() {
		if (this.error) {
			this.log(this.error.toString());
		}
	}
}
