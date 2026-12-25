import {useMemo, useState} from 'react';

import {
	ModelEditor,
	SchemaDiagram,
	checkDraft,
	createDraft,
	fromDraft,
	toDraft,
} from '@bmoor/modeling-viz';
import type {ModelDraft} from '@bmoor/modeling-viz';
import {Button, Message, Panel, Split} from '@bmoor/viz';

import type {StudioState} from '../server/studio.interface.ts';
import {api} from './api.ts';
import {ErrorMessage, RemoveButton} from './parts.tsx';

// the draft that has no model yet
const NEW = '';

export interface ModelsPageProps {
	state: StudioState;
	setState: (state: StudioState) => void;
}

export function ModelsPage({state, setState}: ModelsPageProps) {
	const [selected, setSelected] = useState<string>(null);
	// by model, so you can look at another one without losing changes
	const [drafts, setDrafts] = useState<Record<string, ModelDraft>>({});
	const [error, setError] = useState<unknown>(null);
	const [isSaving, setSaving] = useState(false);

	const saved = state.models.filter(
		({reference}) => reference === selected,
	)[0];
	const draft = useMemo(() => {
		if (selected !== null && drafts[selected]) {
			return drafts[selected];
		} else if (saved) {
			return toDraft(saved);
		} else {
			return null;
		}
	}, [drafts, saved, selected]);
	const isNew = selected === NEW;
	const isChanged = selected !== null && !!drafts[selected];

	// the way it would look
	const schemas = useMemo(() => {
		const rtn = state.models.map(({reference}, i) => {
			if (drafts[reference]) {
				return fromDraft(drafts[reference]);
			} else {
				return state.models[i];
			}
		});
		const added = drafts[NEW];

		if (
			added &&
			added.reference &&
			!rtn.some(({reference}) => reference === added.reference)
		) {
			rtn.push(fromDraft(added));
		}

		return rtn;
	}, [state.models, drafts]);

	const isTaken =
		isNew &&
		!!draft &&
		state.models.some(({reference}) => reference === draft.reference);
	const isReady =
		!!draft && !isTaken && !checkDraft(draft, schemas).length;

	function setDraft(ref: string, next: ModelDraft) {
		const rtn = Object.assign({}, drafts, {[ref]: next});

		if (!next) {
			delete rtn[ref];
		}

		setDrafts(rtn);
	}

	function select(ref: string) {
		setError(null);

		// the diagram has the new one under the name it's going to have
		if (
			drafts[NEW] &&
			ref === drafts[NEW].reference &&
			!state.models.some(({reference}) => reference === ref)
		) {
			setSelected(NEW);
		} else {
			setSelected(ref);
		}
	}

	function add() {
		if (!drafts[NEW]) {
			setDraft(NEW, createDraft());
		}

		select(NEW);
	}

	function discard() {
		setDraft(selected, null);
		setError(null);

		if (isNew) {
			setSelected(null);
		}
	}

	async function save() {
		setSaving(true);

		try {
			setState(await api.saveModel(draft.reference, fromDraft(draft)));
			setDraft(selected, null);
			setSelected(draft.reference);
			setError(null);
		} catch (ex) {
			setError(ex);
		}

		setSaving(false);
	}

	async function remove() {
		try {
			setState(await api.removeModel(selected));
			setDraft(selected, null);
			setSelected(null);
			setError(null);
		} catch (ex) {
			setError(ex);
		}
	}

	let side = null;
	if (draft) {
		side = (
			<Panel
				title={isNew ? 'New model' : selected}
				actions={
					<>
						{!isNew && <RemoveButton label="Remove" onRemove={remove} />}
						<Button isDisabled={!isChanged} onClick={discard}>
							Discard
						</Button>
						<Button
							kind="primary"
							isDisabled={!isChanged || !isReady || isSaving}
							onClick={save}
						>
							Save
						</Button>
					</>
				}
			>
				<div className="studio-stack">
					<ErrorMessage error={error} />
					{isTaken && (
						<Message kind="error">That model already exists</Message>
					)}
					{state.warnings
						.filter(({model}) => model === selected)
						.map(({message}) => (
							<Message key={message} kind="warning">
								{message}
							</Message>
						))}
					<ModelEditor
						key={selected}
						draft={draft}
						canRename={isNew}
						schemas={schemas}
						types={state.types}
						hooks={state.hooks}
						onChange={(next) => setDraft(selected, next)}
					/>
				</div>
			</Panel>
		);
	} else {
		side = (
			<Panel title="Models">
				<div className="studio-stack">
					<ErrorMessage error={error} />
					<p>Pick a model in the diagram to edit it, or add one.</p>
				</div>
			</Panel>
		);
	}

	const changed = Object.keys(drafts).map((ref) => ref || 'the new model');

	return (
		<Split sideWidth="58%" side={side}>
			<Panel
				title="Schema"
				hasPadding={false}
				actions={
					<>
						{changed.length > 0 && (
							<span className="studio-note">
								Not saved: {changed.join(', ')}
							</span>
						)}
						<Button onClick={add}>+ Model</Button>
					</>
				}
			>
				{schemas.length > 0 ? (
					<SchemaDiagram
						schemas={schemas}
						selected={isNew && draft ? draft.reference : selected}
						onSelect={select}
					/>
				) : (
					<p className="viz-empty">No models yet</p>
				)}
			</Panel>
		</Split>
	);
}
