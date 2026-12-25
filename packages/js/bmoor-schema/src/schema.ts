import {isArray} from '@bmoor/compare';
import {DynamicObject} from '@bmoor/object';
import {implode} from '@bmoor/path';

import type {
	FieldInterface,
	FieldJSON,
	FieldReference,
} from './field.interface.ts';
import {Field} from './field.ts';
import type {
	RelationshipJSON,
	RelationshipReference,
} from './relationship.interface.ts';
import type {
	SchemaFieldSet,
	SchemaInterface,
	SchemaJSON,
	SchemaReference,
	SchemaSettings,
	SchemaStructure,
} from './schema.interface.ts';

export function reduceStructure(
	structure: SchemaStructure,
): SchemaFieldSet {
	if (Array.isArray(structure)) {
		return structure;
	} else {
		const paths = implode(structure);
		return Object.entries(paths).map(([path, reference]) => {
			// a template array holds one reference, nested as deep as the path's arrays
			let ref = reference;
			while (isArray(ref)) {
				ref = ref[0];
			}

			return {
				ref: <string>ref,
				path,
			};
		});
	}
}

export class Schema implements SchemaInterface {
	fields: Record<FieldReference, FieldInterface>;
	settings: SchemaSettings;

	constructor(schema: SchemaSettings) {
		this.settings = schema; // I'll probably change this later, but for now, is what it is

		this.defineFields();
	}

	assignField(ref: FieldReference, field: FieldInterface) {
		field.setSchema(this);

		this.fields[ref] = field;
	}

	defineFields() {
		const schema = this.settings;

		if ('info' in schema) {
			// base defintion
			const fields: FieldJSON[] = reduceStructure(schema.structure).map(
				(field) =>
					Object.assign({}, field, {
						info: schema.info[field.ref],
					}),
			);

			this.fields = {};
			fields.forEach((fieldSchema, dex) => {
				const field = new Field(fieldSchema);
				const ref = field.getReference() || 'field_' + dex;

				return this.assignField(ref, field);
			});
		} else {
			// synthetic schema, the fields are already built and point back to their source
			this.fields = {};
			schema.structure.forEach((field, dex) => {
				const ref = field.getReference() || 'field_' + dex;

				return this.assignField(ref, field);
			});
		}
	}

	getReference(): SchemaReference {
		return this.settings.reference;
	}

	getRelationships(): RelationshipJSON[] {
		if ('relationships' in this.settings && this.settings.relationships) {
			return this.settings.relationships;
		} else {
			return [];
		}
	}

	getRelationship(ref: RelationshipReference): RelationshipJSON {
		for (const relationship of this.getRelationships()) {
			if (relationship.reference === ref) {
				return relationship;
			}
		}

		return null;
	}

	// the relationship whose nested data lives on this field, if there is one
	getMountRelationship(ref: FieldReference): RelationshipJSON {
		for (const relationship of this.getRelationships()) {
			if (relationship.mount === ref) {
				return relationship;
			}
		}

		return null;
	}

	getFields(): FieldInterface[] {
		return Object.values(this.fields);
	}

	getPrimaryFields(): FieldInterface[] {
		return this.getFields().filter((field) => {
			const info = field.getInfo();
			if ('primary' in info) {
				return info.primary;
			} else {
				return false;
			}
		});
	}

	getMountFields(): FieldInterface[] {
		return this.getFields().filter(
			(field) => this.getMountRelationship(field.getReference()) !== null,
		);
	}

	getField(ref: FieldReference): FieldInterface {
		return this.fields[ref];
	}

	implode(root: DynamicObject): DynamicObject {
		const rtn = {};

		for (const [key, field] of Object.entries(this.fields)) {
			rtn[key] = field.read(root);
		}

		return rtn;
	}

	explode(root: DynamicObject): DynamicObject {
		const rtn = {};

		for (const [key, field] of Object.entries(this.fields)) {
			field.write(rtn, root[key]);
		}

		return rtn;
	}

	toJSON(): SchemaJSON {
		if ('info' in this.settings) {
			return this.settings;
		} else {
			const rtn = {
				reference: this.settings.reference,
				structure: [],
			};

			for (const field of Object.values(this.fields)) {
				rtn.structure.push(field.toJSON());
			}

			return rtn;
		}
	}
}
