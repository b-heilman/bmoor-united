import {DynamicObject} from '@bmoor/object';

import {DictionaryInterface} from './dictionary.interface.ts';
import {FieldInterface, FieldNeed} from './field.interface.ts';
import {SchemaInterface} from './schema.interface.ts';
import type {
	SchemaValidationError,
	ValidationError,
	ValidationFn,
	ValidationReference,
} from './validation.interface.ts';
import type {ValidatorInterface} from './validator.interface.ts';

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

	async validateField(
		obj: DynamicObject,
		field: FieldInterface,
	): Promise<ValidationError> {
		const types = this.env.getTyping();
		const type = types.getType(field.getType());

		if (field.getInfo().computed) {
			// computed fields take no input, so there's nothing to check
			return null;
		} else if (!type) {
			return 'is an unknown type';
		} else {
			const input = field.read(obj);
			const toTest = type.info.validations;
			const info = field.getInfo();
			const c = toTest.length;

			let rtn = null;
			let testing;
			// a missing value is checked against need below, many or not
			if (info.isMany && input !== null && input !== undefined) {
				if (!Array.isArray(input)) {
					return 'expected array';
				} else {
					testing = input;
				}
			} else {
				testing = [input];
			}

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

			return rtn;
		}
	}

	// prefix is the path of the mount this schema sits under, so nested errors name the full path
	async validateNested(
		schema: SchemaInterface,
		obj: DynamicObject,
		prefix: string,
	): Promise<SchemaValidationError[]> {
		const results = await Promise.all(
			schema
				.getFields()
				.map(async (field): Promise<SchemaValidationError[]> => {
					const error = await this.validateField(obj, field);
					const relationship = schema.getMountRelationship(
						field.getReference(),
					);

					let path = field.getPath();
					if (prefix) {
						path = prefix + '.' + path;
					}

					let rtn = [];
					if (error) {
						rtn = [
							{
								field: path,
								error,
							},
						];
					} else if (relationship) {
						const mounted = field.read(obj);

						// a mount with no data already got checked against need above
						if (mounted !== null && mounted !== undefined) {
							const other = this.env.getSchema(relationship.other);

							if (relationship.type === 'toOne') {
								rtn = await this.validateNested(other, mounted, path);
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
						}
					}

					return rtn;
				}),
		);

		return results.flat();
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
});
