import {DynamicObject} from '@bmoor/object';
import {Path, PathInterface} from '@bmoor/path';

import type {
	FieldInfo,
	FieldInterface,
	FieldJSON,
	FieldPathLink,
	FieldReference,
	FieldType,
} from './field.interface.ts';
import {SchemaInterface} from './schema.interface.ts';

export class Field<T = unknown> implements FieldInterface {
	source: FieldJSON;
	schema: SchemaInterface;
	path: PathInterface<T>;

	constructor(schema: FieldJSON) {
		this.path = new Path(schema.path);
		this.source = schema;
	}

	getReference(): FieldReference {
		return this.source.ref || this.source.path;
	}

	getType(): FieldType {
		return this.source.info.type;
	}

	getInfo(): FieldInfo {
		return this.source.info;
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

	toJSON(): FieldJSON {
		return this.source;
	}
}
