import {useEffect, useState} from 'react';

import {Tabs} from '@bmoor/viz';

import type {StudioState} from '../server/studio.interface.ts';
import {api} from './api.ts';
import {DataPage} from './data-page.tsx';
import {GraphqlPage} from './graphql-page.tsx';
import {GraphsPage} from './graphs-page.tsx';
import {ModelsPage} from './models-page.tsx';
import {ErrorMessage} from './parts.tsx';

const pages = [
	{ref: 'models', label: 'Models'},
	{ref: 'data', label: 'Data'},
	{ref: 'graphs', label: 'Graphs'},
	{ref: 'graphql', label: 'GraphQL'},
];

function readPage(): string {
	const ref = window.location.hash.substring(1);

	if (pages.some((page) => page.ref === ref)) {
		return ref;
	} else {
		return pages[0].ref;
	}
}

export function App() {
	const [page, setPage] = useState(readPage);
	const [state, setState] = useState<StudioState>(null);
	const [error, setError] = useState<unknown>(null);

	useEffect(() => {
		function onHash() {
			setPage(readPage());
		}

		window.addEventListener('hashchange', onHash);
		api.getState().then(setState, setError);

		return () => window.removeEventListener('hashchange', onHash);
	}, []);

	return (
		<div className="viz studio">
			<header>
				<h1>bmoor studio</h1>
				<Tabs
					label="Pages"
					tabs={pages}
					value={page}
					onChange={(ref) => {
						window.location.hash = ref;
					}}
				/>
			</header>
			<main>
				<ErrorMessage error={error} />
				{state && (
					<>
						{/* stays around, so drafts survive a look at another page */}
						<div className="studio-page" hidden={page !== 'models'}>
							<ModelsPage state={state} setState={setState} />
						</div>
						{page === 'data' && <DataPage state={state} />}
						{page === 'graphs' && (
							<GraphsPage state={state} setState={setState} />
						)}
						{page === 'graphql' && <GraphqlPage state={state} />}
					</>
				)}
			</main>
		</div>
	);
}
