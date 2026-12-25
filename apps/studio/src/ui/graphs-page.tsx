import {useEffect, useMemo, useState} from 'react';

import type {GraphComputeJSON} from '@bmoor/graph-compute';
import {
	FeatureTable,
	IntervalDiagram,
	NodeDetails,
	getFeatures,
	getGraphs,
	getIntervals,
	getTypes,
} from '@bmoor/graph-viz';
import {CheckField, Panel, SelectField, Split} from '@bmoor/viz';

import type {StudioState} from '../server/studio.interface.ts';
import {api, parseJson} from './api.ts';
import {ErrorMessage, RemoveButton} from './parts.tsx';

export interface GraphsPageProps {
	state: StudioState;
	setState: (state: StudioState) => void;
}

interface GraphViewProps {
	data: GraphComputeJSON;
}

function GraphView({data}: GraphViewProps) {
	const graphs = useMemo(() => getGraphs(data), [data]);
	const features = useMemo(() => getFeatures(graphs), [graphs]);
	const types = useMemo(() => getTypes(graphs), [graphs]);
	const [interval, setInterval] = useState(
		(getIntervals(data)[0] || {ref: null}).ref,
	);
	const [node, setNode] = useState<string>(null);
	const [showEvents, setShowEvents] = useState(false);
	const [feature, setFeature] = useState(features[0]);
	const [type, setType] = useState('');
	const graph = data.sections[interval];

	return (
		<div className="studio-graph">
			<Split
				sideWidth="300px"
				side={
					<Panel title="Node">
						{node && graph ? (
							<NodeDetails graph={graph} node={node} onSelect={setNode} />
						) : (
							<p>Pick a node to see what it has.</p>
						)}
					</Panel>
				}
			>
				<Panel
					title="Graph"
					hasPadding={false}
					actions={
						<CheckField
							label="Show events"
							value={showEvents}
							onChange={setShowEvents}
						/>
					}
				>
					<IntervalDiagram
						data={data}
						interval={interval}
						onInterval={setInterval}
						showEvents={showEvents}
						selected={node}
						// there's nothing more to say about an event
						onSelect={(ref) => {
							if (!ref || !ref.startsWith('event:')) {
								setNode(ref);
							}
						}}
					/>
				</Panel>
			</Split>
			<Panel
				title="Over time"
				hasPadding={false}
				actions={
					<>
						<SelectField
							isBare
							label="Feature"
							value={feature}
							options={features}
							onChange={setFeature}
						/>
						<SelectField
							isBare
							label="Type"
							value={type}
							options={types}
							empty="every type"
							onChange={setType}
						/>
					</>
				}
			>
				<FeatureTable
					data={data}
					feature={feature}
					type={type}
					selected={node}
					interval={interval}
					onPick={(ref, picked) => {
						setNode(ref);
						setInterval(picked);
					}}
				/>
			</Panel>
		</div>
	);
}

export function GraphsPage({state, setState}: GraphsPageProps) {
	const [name, setName] = useState(state.graphs[0]);
	const [loaded, setLoaded] = useState<{
		name: string;
		data: GraphComputeJSON;
	}>(null);
	const [error, setError] = useState<unknown>(null);
	const [version, setVersion] = useState(0);

	useEffect(() => {
		let isCurrent = true;

		async function load() {
			try {
				const {graph} = await api.getGraph(name);

				// somebody could have picked another one by now
				if (isCurrent) {
					setLoaded({name, data: graph});
				}
			} catch (ex) {
				if (isCurrent) {
					setError(ex);
				}
			}
		}

		if (name) {
			load();
		}

		return () => {
			isCurrent = false;
		};
	}, [name, version]);

	async function importFile(file: File) {
		try {
			const ref = file.name.replace(/\.json$/i, '');

			setState(await api.saveGraph(ref, parseJson(await file.text())));
			setName(ref);
			setVersion(version + 1);
			setError(null);
		} catch (ex) {
			setError(ex);
		}
	}

	async function remove() {
		try {
			const next = await api.removeGraph(name);

			setState(next);
			setLoaded(null);
			setName(next.graphs[0]);
			setError(null);
		} catch (ex) {
			setError(ex);
		}
	}

	return (
		<div className="studio-graphs">
			<div className="viz viz-actions">
				{state.graphs.length > 0 && (
					<>
						<SelectField
							isBare
							label="Graph"
							value={name}
							options={state.graphs}
							onChange={setName}
						/>
						<RemoveButton label="Remove" onRemove={remove} />
					</>
				)}
				<label className="viz-button studio-import">
					Import json
					<input
						type="file"
						accept=".json,application/json"
						onChange={(event) => {
							const file = event.target.files[0];

							if (file) {
								importFile(file);
							}

							// or the same file again wouldn't be a change
							event.target.value = '';
						}}
					/>
				</label>
				<span className="studio-note">
					A graph is what dump() of @bmoor/graph-compute gives you
				</span>
			</div>
			<ErrorMessage error={error} />
			{loaded && loaded.name === name && (
				<GraphView key={name + version} data={loaded.data} />
			)}
		</div>
	);
}
