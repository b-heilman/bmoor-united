import type {FieldInfo} from './field.interface.ts';

export type ValidationReference = string;

export type ValidationError = string | null;

// what validateSchema returns, the error along with the path of the field it's for
export interface SchemaValidationError {
	field: string;
	error: string;
}

// Only returns a string if invalid, otherwise returns null
export type ValidationFn = (
	value: any, // eslint-disable-line  @typescript-eslint/no-explicit-any
	info: FieldInfo,
) => Promise<ValidationError>;

export interface ValidationJSON {
	reference: ValidationReference;
}
