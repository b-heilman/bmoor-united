import {DynamicObject} from '@bmoor/object';
import {Path} from '@bmoor/path';

import {DictionaryInterface} from './dictionary.interface.ts';
import {FieldInterface, FieldNeed} from './field.interface.ts';
import type {RelationshipJSON} from './relationship.interface.ts';
import {SchemaInterface} from './schema.interface.ts';
import type {
	SchemaValidationError,
	ValidationError,
	ValidationFn,
	ValidationReference,
} from './validation.interface.ts';
import type {ValidatorInterface} from './validator.interface.ts';

// one value to check, and the exact path it was found at
interface Located {
	path: string;
	value?: unknown;
	error?: string;
}

const paths: Map<string, Path> = new Map();

function readPath(root: unknown, path: string): unknown {
	let reader = paths.get(path);
	if (!reader) {
		reader = new Path(path);
		paths.set(path, reader);
	}

	return reader.read(<DynamicObject>root);
}

// chunks are the path split on [], every item of a list gets located on its own
function locate(
	root: unknown,
	[chunk, ...rest]: string[],
	prefix: string,
): Located[] {
	const path = prefix + chunk;

	let value = root;
	if (chunk) {
		value = readPath(root, chunk.replace(/^\./, ''));
	}

	if (!rest.length) {
		return [
			{
				path,
				value,
			},
		];
	} else if (value === null || value === undefined) {
		// no list means no items to check
		return [];
	} else if (!Array.isArray(value)) {
		return [
			{
				path,
				error: 'expected array',
			},
		];
	} else {
		return value.flatMap((item, i) =>
			locate(item, rest, path + '[' + i + ']'),
		);
	}
}

// tags[] is the list itself, the same as tags with isMany
function locateField(
	field: FieldInterface,
	obj: DynamicObject,
): Located[] {
	return locate(obj, field.getPath().replace(/\[\]$/, '').split('[]'), '');
}

function isList(field: FieldInterface): boolean {
	return field.getInfo().isMany || field.getPath().endsWith('[]');
}

export class Validator implements ValidatorInterface {
	env: DictionaryInterface;
	index: Record<ValidationReference, ValidationFn>;

	constructor(
		validations: Record<ValidationReference, ValidationFn> = {},
	) {
		this.index = validations;
	}

	setDictionary(env: DictionaryInterface) {
		this.env = env;
	}

	clear() {
		this.index = {};
	}

	define(validations: Record<ValidationReference, ValidationFn>) {
		this.index = {...this.index, ...validations};
	}

	addValidation(type: ValidationReference, info: ValidationFn) {
		this.index[type] = info;
	}

	getValidation(type: ValidationReference): ValidationFn | null {
		if (type in this.index) {
			return this.index[type];
		} else {
			return null;
		}
	}

	async validateValue(
		field: FieldInterface,
		input: unknown,
	): Promise<ValidationError> {
		const info = field.getInfo();
		const type = this.env.getTyping().getType(field.getType());

		let rtn = null;
		if (!type) {
			rtn = 'is an unknown type';
		} else {
			let testing = [input];
			// a missing value is checked against need below, many or not
			if (isList(field) && input !== null && input !== undefined) {
				if (Array.isArray(input)) {
					testing = input;
				} else {
					testing = [];
					rtn = 'expected array';
				}
			}

			const toTest = type.validations || [];
			const c = toTest.length;
			for (let j = 0, co = testing.length; j < co && rtn === null; j++) {
				const value = testing[j];

				// need is checked even when the type has no validations
				if (value === null || value === undefined) {
					if (info.need === FieldNeed.required) {
						rtn = 'is required';
					} else if (info.need === FieldNeed.optional && value === null) {
						rtn = 'as optional field is null';
					}
				} else {
					for (let i = 0; i < c && rtn === null; i++) {
						const validation = this.getValidation(toTest[i]);

						if (validation) {
							rtn = await validation(value, info);
						}
					}
				}
			}
		}

		return rtn;
	}

	// the first thing wrong with the field, validateSchema says which item it was
	async validateField(
		obj: DynamicObject,
		field: FieldInterface,
	): Promise<ValidationError> {
		let rtn = null;

		// computed fields take no input, so there's nothing to check
		if (!field.getInfo().computed) {
			for (const {value, error} of locateField(field, obj)) {
				if (rtn === null) {
					rtn = error || (await this.validateValue(field, value));
				}
			}
		}

		return rtn;
	}

	async validateMount(
		relationship: RelationshipJSON,
		mounted: unknown,
		path: string,
	): Promise<SchemaValidationError[]> {
		const other = this.env.getSchema(relationship.other);

		let rtn = [];
		if (relationship.type === 'toOne') {
			rtn = await this.validateNested(other, <DynamicObject>mounted, path);
		} else if (!Array.isArray(mounted)) {
			rtn = [
				{
					field: path,
					error: 'toMany implies array, but none received',
				},
			];
		} else {
			const nested = await Promise.all(
				mounted.map((item, i) =>
					this.validateNested(other, item, path + '[' + i + ']'),
				),
			);

			rtn = nested.flat();
		}

		return rtn;
	}

	async validateLocated(
		field: FieldInterface,
		relationship: RelationshipJSON,
		value: unknown,
		path: string,
	): Promise<SchemaValidationError[]> {
		const error = await this.validateValue(field, value);

		let rtn = [];
		if (error) {
			rtn = [
				{
					field: path,
					error,
				},
			];
		} else if (relationship && value !== null && value !== undefined) {
			// a mount with no data already got checked against need above
			rtn = await this.validateMount(relationship, value, path);
		}

		return rtn;
	}

	// prefix is the path of the mount this schema sits under, so nested errors name the full path
	async validateNested(
		schema: SchemaInterface,
		obj: DynamicObject,
		prefix: string,
	): Promise<SchemaValidationError[]> {
		// validations can be slow, so they all run together
		const running: (
			| SchemaValidationError[]
			| Promise<SchemaValidationError[]>
		)[] = [];
		const badLists = new Set<string>();

		for (const field of schema.getFields()) {
			// computed fields take no input, so there's nothing to check
			if (!field.getInfo().computed) {
				const relationship = schema.getMountRelationship(
					field.getReference(),
				);

				for (const {path, value, error} of locateField(field, obj)) {
					let fullPath = path;
					if (prefix) {
						fullPath = prefix + '.' + path;
					}

					if (!error) {
						running.push(
							this.validateLocated(field, relationship, value, fullPath),
						);
					} else if (!badLists.has(path)) {
						// every field under the list runs into this, but it's only one error
						badLists.add(path);
						running.push([
							{
								field: fullPath,
								error,
							},
						]);
					}
				}
			}
		}

		return (await Promise.all(running)).flat();
	}

	async validateSchema(
		schema: SchemaInterface,
		obj: DynamicObject,
	): Promise<SchemaValidationError[]> {
		return this.validateNested(schema, obj, '');
	}
}

/*
	Types can be defined and assumed validations registered.  Validations can then be added, removed, 
	or edited here to effect how types are validated.

	I used to assume there would be a generic central schema, but going forward I am going to allow 
	synthetic schemas, like User -> UserUpdate where the requirements can be more finetuned.
	The synthetic schemas point back to the primary schema.  If User schema is different from what 
	would be sent on create, you can set up a synthetic User -> UserCreate.  This allows me to remove
	mode from being passed around
*/
export const validator = new Validator({
	string: async (input) =>
		typeof input === 'string' ? null : 'is not a string',
	number: async (input) =>
		typeof input === 'number' ? null : 'is not a number',
	int: async (input) =>
		Number.isInteger(input) ? null : 'is not integer',
	float: async (input) => (!Number.isInteger(input) ? null : 'is integer'),
	datetime: async (input) =>
		input instanceof Date && !Number.isNaN(input.getTime())
			? null
			: 'is not a date',
});
