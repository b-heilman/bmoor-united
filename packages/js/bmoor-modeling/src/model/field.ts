import {DynamicObject} from '@bmoor/object';
import {Path, PathInterface} from '@bmoor/path';
import {Field, FieldType} from '@bmoor/schema';

import type {ModelTyping} from './context.interface.ts';
import type {
	ModelFieldInfo,
	ModelFieldInterface,
	ModelFieldJSON,
} from './field.interface.ts';

export class ModelField<T = unknown>
	extends Field<T>
	implements ModelFieldInterface
{
	source: ModelFieldJSON;
	storagePath: PathInterface<T>;
	externalType: FieldType;

	constructor(schema: ModelFieldJSON) {
		super(schema);

		if (schema.storagePath) {
			this.storagePath = new Path(schema.storagePath);
		} else {
			this.storagePath = this.path;
		}
	}

	getInfo(): ModelFieldInfo {
		return this.source.info;
	}

	getStoragePath(): string {
		return this.source.storagePath || this.getPath();
	}

	getExternalPath(): string {
		return this.source.externalPath || this.getPath();
	}

	// the model builds its converters once, so what's external gets decided once too
	setTyping(typing: ModelTyping): void {
		const type = typing.getType(this.getType());

		if (type) {
			this.externalType = type.alias.external;
		} else {
			this.externalType = undefined;
		}
	}

	getExternalType(): FieldType {
		const {external} = this.source.info;

		if (external) {
			return external;
		} else if (this.externalType) {
			return this.externalType;
		} else {
			return this.getType();
		}
	}

	readStorage(root: DynamicObject<T>): T {
		return this.storagePath.read(root);
	}

	writeStorage(root: DynamicObject<T>, v: T): void {
		return this.storagePath.write(root, v);
	}
}
