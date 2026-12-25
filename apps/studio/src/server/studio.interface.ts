import type {GraphComputeJSON} from '@bmoor/graph-compute';
import type {ModelJSON} from '@bmoor/modeling';

export interface StudioWarning {
	model: string;
	message: string;
}

// everything the page needs to start
export interface StudioState {
	models: ModelJSON[];
	graphs: string[];
	types: string[];
	hooks: string[];
	warnings: StudioWarning[];
	graphql: {
		schema: string;
		error: string; // why there's no schema
	};
}

export interface StudioRecordRef {
	[field: string]: unknown;
}

export interface StudioGraph {
	reference: string;
	graph: GraphComputeJSON;
}

export interface StudioError {
	message: string;
	code: string;
	context: object;
}
