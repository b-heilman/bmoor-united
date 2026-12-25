import type {
	StudioError,
	StudioGraph,
	StudioState,
} from '../server/studio.interface.ts';

export type Json = Record<string, unknown>;

export class ApiError extends Error {
	details: StudioError;

	constructor(details: StudioError) {
		super(details.message);

		this.details = details;
	}
}

async function send<T>(
	method: string,
	parts: string[],
	body?: unknown,
): Promise<T> {
	const res = await fetch(
		'/api/' + parts.map(encodeURIComponent).join('/'),
		{
			method,
			headers: {
				'content-type': 'application/json',
			},
			body: body === undefined ? undefined : JSON.stringify(body),
		},
	);
	const content = await res.json();

	if (res.ok) {
		return <T>content;
	} else {
		throw new ApiError(content);
	}
}

export const api = {
	getState() {
		return send<StudioState>('GET', ['state']);
	},
	saveModel(ref: string, model: object) {
		return send<StudioState>('PUT', ['models', ref], model);
	},
	removeModel(ref: string) {
		return send<StudioState>('DELETE', ['models', ref]);
	},
	getRecords(model: string) {
		return send<Json[]>('GET', ['records', model]);
	},
	createRecord(model: string, record: Json) {
		return send<Json[]>('POST', ['records', model], record);
	},
	replaceRecord(model: string, ref: Json, record: Json) {
		return send<Json[]>('PUT', ['records', model], {ref, record});
	},
	removeRecord(model: string, ref: Json) {
		return send<Json[]>('DELETE', ['records', model], ref);
	},
	getGraph(ref: string) {
		return send<StudioGraph>('GET', ['graphs', ref]);
	},
	saveGraph(ref: string, graph: unknown) {
		return send<StudioState>('PUT', ['graphs', ref], graph);
	},
	removeGraph(ref: string) {
		return send<StudioState>('DELETE', ['graphs', ref]);
	},
	runGraphql(query: string, variables: Json) {
		return send<Json>('POST', ['graphql'], {query, variables});
	},
};

export function parseJson(text: string): Json {
	return <Json>JSON.parse(text);
}

// what to show for anything that got thrown
export function describeError(ex: unknown): {
	message: string;
	details: string;
} {
	if (ex instanceof ApiError) {
		const {message, code, context} = ex.details;

		return {
			message: `${message} (${code})`,
			details: Object.keys(context).length
				? JSON.stringify(context, null, 2)
				: '',
		};
	} else {
		return {
			message: (<Error>ex).message,
			details: '',
		};
	}
}
