import {DictionaryInterface} from './dictionary.interface.ts';
import {FieldInterface} from './field.interface.ts';
import {SchemaInterface} from './schema.interface.ts';
import type {
	SchemaValidationError,
	ValidationError,
	ValidationFn,
	ValidationReference,
} from './validation.interface.ts';

export interface ValidatorInterface {
	setDictionary(know: DictionaryInterface);

	define(types: Record<ValidationReference, ValidationFn>);
	addValidation(type: ValidationReference, info: ValidationFn): void;
	getValidation(type: ValidationReference): ValidationFn | null;

	validateField(
		// eslint-disable-next-line  @typescript-eslint/no-explicit-any
		value: any,
		info: FieldInterface,
	): Promise<ValidationError>;
	validateSchema(
		schema: SchemaInterface,
		// eslint-disable-next-line  @typescript-eslint/no-explicit-any
		obj: any,
	): Promise<SchemaValidationError[]>;
}
