import type {HookReference} from '@bmoor/modeling';
import type {FieldNeed, FieldType, SchemaJSON} from '@bmoor/schema';
import {Button, CheckField, SelectField, TextField} from '@bmoor/viz';

import {
	addField,
	addRelationship,
	changeField,
	changeInfo,
	changeRelationship,
	checkDraft,
	getFieldRefs,
	removeField,
	removeRelationship,
	renameField,
	toggleStructure,
} from './draft.ts';
import type {
	DraftIssue,
	FieldDraft,
	ModelDraft,
	OtherStructure,
	RelationshipDraft,
} from './draft.ts';
import {getHookName, toNeed, toRelationshipType} from './options.ts';

export interface ModelEditorProps {
	draft: ModelDraft;
	onChange: (draft: ModelDraft) => void;
	schemas: SchemaJSON[]; // the other models, for relationships
	types: FieldType[];
	hooks?: HookReference[];
	canRename?: boolean; // on by default
}

interface PartProps extends ModelEditorProps {
	issues: DraftIssue[];
}

const needs: FieldNeed[] = toNeed(['required', 'nullable', 'optional']);

function Issues(props: {issues: DraftIssue[]; of: string}) {
	return props.issues
		.filter((issue) => issue.key === props.of)
		.map((issue) => (
			<p key={issue.message} className="viz-error">
				{issue.message}
			</p>
		));
}

// the path and type of a field in one of the other structures
function OtherCells(
	props: PartProps & {field: FieldDraft; target: OtherStructure},
) {
	const {draft, field, target, onChange} = props;

	return (
		<>
			<td>
				<TextField
					isBare
					label={`${target} path of ${field.ref}`}
					value={field[target]}
					placeholder="left out"
					onChange={(value) =>
						onChange(changeField(draft, field.key, {[target]: value}))
					}
				/>
			</td>
			<td>
				<SelectField
					isBare
					label={`${target} type of ${field.ref}`}
					value={field.info[target]}
					options={props.types}
					empty="same"
					onChange={(value) =>
						onChange(
							changeInfo(draft, field.key, {
								[target]: value || undefined,
							}),
						)
					}
				/>
			</td>
		</>
	);
}

function FieldRow(props: PartProps & {field: FieldDraft}) {
	const {draft, field, issues, onChange} = props;
	const hook = getHookName(field.hook);
	const name = field.ref || 'the new field';

	return (
		<tr>
			<td>
				<TextField
					isBare
					label={'Name of ' + name}
					value={field.ref}
					onChange={(value) =>
						onChange(renameField(draft, field.key, value))
					}
				/>
				<Issues issues={issues} of={field.key} />
			</td>
			<td>
				<TextField
					isBare
					label={'Path of ' + name}
					value={field.path}
					onChange={(value) =>
						onChange(changeField(draft, field.key, {path: value}))
					}
				/>
			</td>
			<td>
				<SelectField
					isBare
					label={'Type of ' + name}
					value={field.info.type}
					options={props.types}
					onChange={(value) =>
						onChange(changeInfo(draft, field.key, {type: value}))
					}
				/>
			</td>
			<td>
				<CheckField
					isBare
					label={name + ' is primary'}
					value={field.info.primary}
					onChange={(value) =>
						onChange(
							changeInfo(draft, field.key, {
								primary: value || undefined,
							}),
						)
					}
				/>
			</td>
			<td>
				<CheckField
					isBare
					label={name + ' is a list'}
					value={field.info.isMany}
					onChange={(value) =>
						onChange(
							changeInfo(draft, field.key, {
								isMany: value || undefined,
							}),
						)
					}
				/>
			</td>
			<td>
				<SelectField
					isBare
					label={'Need of ' + name}
					value={field.info.need}
					options={needs}
					empty="default"
					onChange={(value) =>
						onChange(
							changeInfo(draft, field.key, {
								need: toNeed([value])[0],
							}),
						)
					}
				/>
			</td>
			<td>
				<SelectField
					isBare
					label={'Hook of ' + name}
					value={hook.name}
					options={props.hooks || []}
					empty="none"
					isDisabled={hook.isCustom}
					onChange={(value) =>
						onChange(changeField(draft, field.key, {hook: value || null}))
					}
				/>
			</td>
			{draft.hasExternal && <OtherCells {...props} target="external" />}
			{draft.hasStorage && <OtherCells {...props} target="storage" />}
			<td>
				<Button
					kind="quiet"
					label={'Remove ' + name}
					onClick={() => onChange(removeField(draft, field.key))}
				>
					×
				</Button>
			</td>
		</tr>
	);
}

function Relationship(
	props: PartProps & {relationship: RelationshipDraft},
) {
	const {draft, relationship, schemas, issues, onChange} = props;
	const {key, fields, otherFields} = relationship;
	const own = draft.fields.map((field) => field.ref).filter((ref) => ref);
	const others = getFieldRefs(draft, schemas, relationship.other) || [];
	const names = Array.from(
		new Set(
			[draft.reference]
				.concat(schemas.map((schema) => schema.reference))
				.filter((ref) => ref),
		),
	);

	function change(settings: Partial<Omit<RelationshipDraft, 'key'>>) {
		onChange(changeRelationship(draft, key, settings));
	}

	return (
		<fieldset className="viz-relationship">
			<legend>{relationship.reference || 'New relationship'}</legend>
			<div className="viz-relationship-row">
				<TextField
					label="Name"
					value={relationship.reference}
					onChange={(reference) => change({reference})}
				/>
				<SelectField
					label="Has"
					value={relationship.type}
					options={[
						{value: 'toOne', label: 'one'},
						{value: 'toMany', label: 'many'},
					]}
					onChange={(type) => change({type: toRelationshipType(type)})}
				/>
				<SelectField
					label="Of model"
					value={relationship.other}
					options={names}
					onChange={(other) =>
						// those were fields of the other one
						change({other, otherFields: fields.map(() => '')})
					}
				/>
				<SelectField
					label="Mounted on"
					value={relationship.mount}
					options={own}
					empty="nothing"
					onChange={(mount) => change({mount})}
				/>
			</div>
			{fields.map((field, i) => (
				<div key={i} className="viz-relationship-row">
					<SelectField
						label={`${draft.reference || 'This'} field`}
						value={field}
						options={own}
						onChange={(value) =>
							change({
								fields: fields.map((old, j) => (i === j ? value : old)),
							})
						}
					/>
					<SelectField
						label={`${relationship.other || 'Other'} field`}
						value={otherFields[i]}
						options={others}
						onChange={(value) =>
							change({
								otherFields: fields.map((_, j) =>
									i === j ? value : otherFields[j],
								),
							})
						}
					/>
					{fields.length > 1 && (
						<Button
							kind="quiet"
							label="Remove this pair"
							onClick={() =>
								change({
									fields: fields.filter((_, j) => i !== j),
									otherFields: otherFields.filter((_, j) => i !== j),
								})
							}
						>
							×
						</Button>
					)}
				</div>
			))}
			<Issues issues={issues} of={key} />
			<div className="viz-actions">
				<Button
					kind="quiet"
					onClick={() =>
						change({
							fields: fields.concat(''),
							otherFields: otherFields.concat(''),
						})
					}
				>
					+ Pair of fields
				</Button>
				<Button
					kind="quiet"
					onClick={() => onChange(removeRelationship(draft, key))}
				>
					Remove relationship
				</Button>
			</div>
		</fieldset>
	);
}

// controlled, so where the draft is saved is up to you
export function ModelEditor(props: ModelEditorProps) {
	const {draft, onChange} = props;
	const issues = checkDraft(draft, props.schemas);

	return (
		<div className="viz viz-model">
			<TextField
				label="Model name"
				value={draft.reference}
				isDisabled={props.canRename === false}
				onChange={(reference) =>
					onChange(Object.assign({}, draft, {reference}))
				}
			/>
			<Issues issues={issues} of={null} />
			<h3>Fields</h3>
			<div className="viz-table">
				<table aria-label="Fields">
					<thead>
						<tr>
							<th scope="col">Name</th>
							<th scope="col">Path</th>
							<th scope="col">Type</th>
							<th scope="col">Primary</th>
							<th scope="col">List</th>
							<th scope="col">Need</th>
							<th scope="col">Hook</th>
							{draft.hasExternal && (
								<>
									<th scope="col">External path</th>
									<th scope="col">External type</th>
								</>
							)}
							{draft.hasStorage && (
								<>
									<th scope="col">Storage path</th>
									<th scope="col">Storage type</th>
								</>
							)}
							<th scope="col">
								<span className="viz-hidden">Remove</span>
							</th>
						</tr>
					</thead>
					<tbody>
						{draft.fields.map((field) => (
							<FieldRow
								key={field.key}
								{...props}
								issues={issues}
								field={field}
							/>
						))}
					</tbody>
				</table>
			</div>
			<div className="viz-actions">
				<Button onClick={() => onChange(addField(draft))}>+ Field</Button>
				<CheckField
					label="Different outside (external)"
					value={draft.hasExternal}
					onChange={(value) =>
						onChange(toggleStructure(draft, 'external', value))
					}
				/>
				<CheckField
					label="Different in storage"
					value={draft.hasStorage}
					onChange={(value) =>
						onChange(toggleStructure(draft, 'storage', value))
					}
				/>
			</div>
			<h3>Relationships</h3>
			{draft.relationships.map((relationship) => (
				<Relationship
					key={relationship.key}
					{...props}
					issues={issues}
					relationship={relationship}
				/>
			))}
			<div className="viz-actions">
				<Button onClick={() => onChange(addRelationship(draft))}>
					+ Relationship
				</Button>
			</div>
		</div>
	);
}
