import {ContextSecurityInterface} from '@bmoor/context';
import type {ServiceContextInterface} from '@bmoor/modeling';
import {
	FieldReference,
	RelationshipReference,
	SchemaReference,
	TypingReference,
} from '@bmoor/schema';

export type GraphqlGenericType = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export type GraphqlResolver<
	ResponseT extends GraphqlGenericType = GraphqlGenericType,
	ArgsT extends GraphqlGenericType = GraphqlGenericType,
	ParentT extends GraphqlGenericType = GraphqlGenericType,
> = (
	parent: ParentT,
	args: ArgsT, // args map to actions, but I don't want to name that here
	ctx: ServiceContextInterface, // whatever the app's server builds per request
) => Promise<ResponseT[] | ResponseT>;

// the resolvers for one graphql type, by field name
export type GraphqlTypeResolvers = Record<string, GraphqlResolver>;

export type GraphqlTypeName = string;

// what toResolvers returns, keyed by graphql type name (Query, a model, or a nested type)
export type GraphqlResolvers = Record<
	GraphqlTypeName,
	GraphqlTypeResolvers
>;

export type GraphqlQueryReference = string;

export type GraphqlQueryParams = Record<string, TypingReference>;

export interface GraphqlQuery {
	schema: SchemaReference;
	hook?: {
		fn: (
			ctx: ContextSecurityInterface,
			params: Record<string, any>, // eslint-disable-line  @typescript-eslint/no-explicit-any
		) => any[]; // eslint-disable-line  @typescript-eslint/no-explicit-any
		params?: GraphqlQueryParams;
	};
	single?: boolean;
	// fields that can be passed as optional args, a list matches any of its values
	filters?: FieldReference[];
	// TODO: relationships to follow
}

export interface GraphqlMount {
	filters?: FieldReference[]; // like a query's, but fields of the other model
}

export interface GraphqlJSON {
	query: Record<GraphqlQueryReference, GraphqlQuery>;
	// settings for the mount of a relationship, by the schema that has it
	mounts?: Record<
		SchemaReference,
		Record<RelationshipReference, GraphqlMount>
	>;
	// eslint-disable-next-line  @typescript-eslint/no-explicit-any
	customTypes?: Record<string, any>;
}
