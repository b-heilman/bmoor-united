import {useCallback, useEffect, useState} from 'react';

import {
	Button,
	Panel,
	SelectField,
	Split,
	Table,
	TextField,
} from '@bmoor/viz';

import type {StudioState} from '../server/studio.interface.ts';
import {api, parseJson} from './api.ts';
import type {Json} from './api.ts';
import {ErrorMessage, RemoveButton} from './parts.tsx';
import {
	formatCell,
	getColumns,
	getKey,
	getRef,
	makeTemplate,
	readPath,
} from './record.ts';

export interface DataPageProps {
	state: StudioState;
}

function toText(record: Json): string {
	return JSON.stringify(record, null, 2);
}

export function DataPage({state}: DataPageProps) {
	const names = state.models.map(({reference}) => reference);
	const [name, setName] = useState(names[0]);
	const [records, setRecords] = useState<Json[]>([]);
	// null is a new one
	const [selected, setSelected] = useState<Json>(null);
	const [text, setText] = useState('');
	const [error, setError] = useState<unknown>(null);
	const model = state.models.filter(
		({reference}) => reference === name,
	)[0];

	const load = useCallback(async () => {
		try {
			setRecords(await api.getRecords(name));
		} catch (ex) {
			setError(ex);
		}
	}, [name]);

	useEffect(() => {
		if (model) {
			setRecords([]);
			setSelected(null);
			setError(null);
			setText(toText(makeTemplate(model)));
			load();
		}
	}, [model, load]);

	if (!model) {
		return (
			<Panel title="Data">
				<p>There are no models yet, start with one of those.</p>
			</Panel>
		);
	}

	const columns = getColumns(model);

	function pick(record: Json) {
		setSelected(record);
		setText(toText(record || makeTemplate(model)));
		setError(null);
	}

	async function run(fn: () => Promise<Json>) {
		try {
			pick(await fn());
			await load();
		} catch (ex) {
			setError(ex);
		}
	}

	function save() {
		run(async () => {
			const record = parseJson(text);

			if (selected) {
				await api.replaceRecord(name, getRef(model, selected), record);
			} else {
				await api.createRecord(name, record);
			}

			return null;
		});
	}

	function remove() {
		run(async () => {
			await api.removeRecord(name, getRef(model, selected));

			return null;
		});
	}

	return (
		<Split
			sideWidth="400px"
			side={
				<Panel
					title={selected ? 'Edit record' : 'New record'}
					actions={
						<>
							{selected && (
								<>
									<RemoveButton label="Remove" onRemove={remove} />
									<Button onClick={() => pick(null)}>New</Button>
								</>
							)}
							<Button kind="primary" onClick={save}>
								Save
							</Button>
						</>
					}
				>
					<div className="studio-stack">
						<ErrorMessage error={error} />
						<TextField
							label="Record as json"
							rows={18}
							value={text}
							onChange={setText}
						/>
					</div>
				</Panel>
			}
		>
			<Panel
				title="Records"
				hasPadding={false}
				actions={
					<SelectField
						isBare
						label="Model"
						value={name}
						options={names}
						onChange={setName}
					/>
				}
			>
				<Table
					label={name + ' records'}
					columns={columns.map((column) => ({
						ref: column.path,
						label: column.path,
						isNumber: column.isNumber,
						render: (record: Json) =>
							formatCell(readPath(record, column.path)),
					}))}
					rows={records}
					getKey={(record) => getKey(model, record)}
					selected={selected ? getKey(model, selected) : null}
					onSelect={(key) =>
						pick(
							records.filter((record) => getKey(model, record) === key)[0],
						)
					}
					empty="No records yet"
				/>
			</Panel>
		</Split>
	);
}
