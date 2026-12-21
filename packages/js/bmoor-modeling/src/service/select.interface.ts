import {DynamicObject} from '@bmoor/object';
import {TypingReference} from '@bmoor/schema';

import type {
	RequestWhereArrayMethods,
	RequestWhereConditionJoin,
	RequestWhereScalarMethods,
} from '../request.interface.ts';

export type ServiceSelectActionType = string;
export type ServiceSelectActionCommand = string;

export type ServiceSelectActionsType = Record<
	ServiceSelectActionType,
	ServiceSelectActionCommand
>;

export type ServiceSelectSettings = Record<
	ServiceSelectActionType,
	{
		type: TypingReference;
		fn?: (input: unknown[], cmd: ServiceSelectActionCommand) => unknown[];
		isAllowed?: (cmd: ServiceSelectActionCommand) => boolean;
	}
>;

// paths are the model's own paths, the service turns them into storage paths
export interface ServiceSelectCondition {
	path: string;
	operator:
		| keyof typeof RequestWhereScalarMethods
		| keyof typeof RequestWhereArrayMethods;
	value: unknown;
}

export interface ServiceSelectExpression {
	join?: RequestWhereConditionJoin;
	conditions: (ServiceSelectCondition | ServiceSelectExpression)[];
}

export interface ServiceSelectSort {
	path: string;
	ascending: boolean;
}

export interface ServiceSelectType {
	params?: DynamicObject; // shorthand, every value here is an eq condition
	where?: ServiceSelectExpression;
	sort?: ServiceSelectSort[];
	offset?: {
		start: string;
		limit: number;
	};
	actions?: ServiceSelectActionsType; // extras the adapter or a service fn handles
}
