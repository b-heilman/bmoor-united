import {useState} from 'react';

import {Button, Message, Panel, Split, TextField} from '@bmoor/viz';

import type {StudioState} from '../server/studio.interface.ts';
import {api, parseJson} from './api.ts';
import type {Json} from './api.ts';
import {ErrorMessage} from './parts.tsx';

export interface GraphqlPageProps {
	state: StudioState;
}

export function GraphqlPage({state}: GraphqlPageProps) {
	const [query, setQuery] = useState(
		'{\n  __schema {\n    queryType {\n      fields { name }\n    }\n  }\n}',
	);
	const [variables, setVariables] = useState('{}');
	const [result, setResult] = useState<Json>(null);
	const [error, setError] = useState<unknown>(null);
	const {schema, error: reason} = state.graphql;

	async function run() {
		try {
			setResult(await api.runGraphql(query, parseJson(variables)));
			setError(null);
		} catch (ex) {
			setResult(null);
			setError(ex);
		}
	}

	return (
		<Split
			sideWidth="42%"
			side={
				<Panel title="Generated schema">
					{schema ? (
						<pre>{schema}</pre>
					) : (
						<Message kind="warning">No schema: {reason}</Message>
					)}
				</Panel>
			}
		>
			<Panel
				title="Query"
				actions={
					<Button kind="primary" isDisabled={!schema} onClick={run}>
						Run
					</Button>
				}
			>
				<div className="studio-stack">
					<TextField
						label="Query"
						rows={10}
						value={query}
						onChange={setQuery}
					/>
					<TextField
						label="Variables as json"
						rows={3}
						value={variables}
						onChange={setVariables}
					/>
					<ErrorMessage error={error} />
					{result && <pre>{JSON.stringify(result, null, 2)}</pre>}
				</div>
			</Panel>
		</Split>
	);
}
