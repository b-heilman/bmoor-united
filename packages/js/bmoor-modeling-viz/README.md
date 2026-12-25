# @bmoor/modeling-viz

See and edit models: a diagram of schemas with their relationships, and an editor for one
model.

## Where it fits

It builds on `@bmoor/viz` and takes plain json, what `toJSON()` of a schema or a model
gives you. From `@bmoor/schema` and `@bmoor/modeling` it only imports types, so none of
their code ends up in your page. `apps/studio` uses it.

## Usage

```tsx
import {useState} from 'react';

import type {ModelJSON} from '@bmoor/modeling';
import {
	ModelEditor,
	SchemaDiagram,
	checkDraft,
	fromDraft,
	toDraft,
} from '@bmoor/modeling-viz';

import '@bmoor/viz/style.css';
import '@bmoor/modeling-viz/style.css';

export function Models(props: {
	models: ModelJSON[];
	onSave: (model: ModelJSON) => void;
}) {
	const [draft, setDraft] = useState(toDraft(props.models[0]));
	const problems = checkDraft(draft, props.models);

	return (
		<>
			<SchemaDiagram schemas={props.models} selected={draft.reference} />
			<ModelEditor
				draft={draft}
				onChange={setDraft}
				schemas={props.models}
				types={['string', 'number', 'json']}
			/>
			<button
				disabled={problems.length > 0}
				onClick={() => props.onSave(fromDraft(draft))}
			>
				Save
			</button>
		</>
	);
}
```

## Drafts

A model spreads a field over `info`, `structure`, `external`, `storage` and `hooks`. A draft
has it as one row, and can be incomplete while you type. `toDraft` and `fromDraft` go back
and forth, and what the editor doesn't know about stays as it was.

- `checkDraft` finds what you'd notice while editing. It's not a replacement for
  `new Model`, whoever saves it still has to try that.
- Renaming a field updates the relationships that use it. The path only follows for a new
  field, for an existing one that would lose the data that's stored there.
