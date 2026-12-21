import {DynamicObject} from '@bmoor/object';
import {Path, PathInterface} from '@bmoor/path';

import type {
	FieldInfo,
	FieldInterface,
	FieldPathLink,
	FieldReference,
	FieldType,
} from '../field.interface.ts';
import {SchemaInterface} from '../schema.interface.ts';
import type {
	SyntheticFieldSettings,
	SyntheticReferenceFieldJSON,
} from './field.interface.ts';

// mounts another schema's field on its own path
export class SyntheticField<T = unknown> implements FieldInterface {
	source: SyntheticFieldSettings;
	schema: SchemaInterface;
	path: PathInterface<T>;

	constructor(schema: SyntheticFieldSettings) {
		this.path = new Path(schema.path);
		this.source = schema;
	}

	getReference(): FieldReference {
		return this.source.ref || this.source.path;
	}

	getType(): FieldType {
		return this.source.extends.getType();
	}

	getInfo(): FieldInfo {
		return this.source.extends.getInfo();
	}

	getPath(): string {
		return this.source.path;
	}

	setSchema(schema: SchemaInterface) {
		this.schema = schema;
	}

	getSchema(): SchemaInterface {
		return this.schema;
	}

	getPathChain(): FieldPathLink[] {
		const chain = this.path.getChain();

		return chain.map((link) => {
			if (link.type === 'leaf') {
				return Object.assign(link, {
					fieldType: this.getType(),
				});
			} else {
				return link;
			}
		});
	}

	read(root: DynamicObject<T>): T {
		return this.path.read(root);
	}

	write(root: DynamicObject<T>, v: T): void {
		return this.path.write(root, v);
	}

	toJSON(): SyntheticReferenceFieldJSON {
		return {
			ref: this.getReference(),
			path: this.getPath(),
			source: {
				schema: this.source.extends.getSchema().getReference(),
				field: this.source.extends.getReference(),
			},
		};
	}
}
