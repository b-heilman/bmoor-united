export type * from './diagram.ts';
export type * from './draft.ts';
export type * from './model-editor.tsx';
export type * from './schema-diagram.tsx';

export {buildDiagram} from './diagram.ts';
export {
	addField,
	addRelationship,
	changeField,
	changeInfo,
	changeRelationship,
	checkDraft,
	createDraft,
	fromDraft,
	getFieldRefs,
	removeField,
	removeRelationship,
	renameField,
	toDraft,
	toggleStructure,
} from './draft.ts';
export {ModelEditor} from './model-editor.tsx';
export {SchemaDiagram} from './schema-diagram.tsx';
export {readStructure} from './structure.ts';
