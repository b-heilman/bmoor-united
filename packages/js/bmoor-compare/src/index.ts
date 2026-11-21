/**
 * The core of bmoor's usefulness
 * @module bmoor
 **/

/**
 * Tests if the value is undefined
 *
 * @function isUndefined
 * @param {*} value - The variable to test
 * @return {boolean}
 **/
export function isUndefined(value: unknown) {
	return value === undefined;
}

/**
 * Tests if the value is not undefined
 *
 * @function isDefined
 * @param {*} value The variable to test
 * @return {boolean}
 **/
export function isDefined(value: unknown) {
	return value !== undefined;
}

/**
 * Tests if the value is a string
 *
 * @function isString
 * @param {*} value The variable to test
 * @return {boolean}
 **/
export function isString(value: unknown) {
	return typeof value === 'string';
}

/**
 * Tests if the value is numeric
 *
 * @function isNumber
 * @param {*} value The variable to test
 * @return {boolean}
 **/
export function isNumber(value: unknown) {
	return typeof value === 'number';
}

/**
 * Tests if the value is a function
 *
 * @function isFuncion
 * @param {*} value The variable to test
 * @return {boolean}
 **/
export function isFunction(value: unknown) {
	return typeof value === 'function';
}

/**
 * Tests if the value is an object
 *
 * @function isObject
 * @param {*} value The variable to test
 * @return {boolean}
 **/
export function isObject(value: unknown) {
	return !!value && typeof value === 'object';
}

/**
 * Tests if the value is a boolean
 *
 * @function isBoolean
 * @param {*} value The variable to test
 * @return {boolean}
 **/
export function isBoolean(value: unknown) {
	return typeof value === 'boolean';
}

/**
 * Tests if the value can be used as an array
 *
 * @function isArrayLike
 * @param {*} value The variable to test
 * @return {boolean}
 **/
export function isArrayLike(value: unknown) {
	// for me, if you have a length, I'm assuming you're array like, might change
	if (value) {
		return isObject(value) && 'length' in <object>value;
	} else {
		return false;
	}
}

/**
 * Tests if the value is an array
 *
 * @function isArray
 * @param {*} value The variable to test
 * @return {boolean}
 **/
export function isArray(value: unknown) {
	return value instanceof Array;
}

/**
 * Tests if the value has no content.
 * If array like, has length == 0.
 * If an object, has no own properties.
 * If a string, is ''.
 * If other, is undefined or null
 *
 * @function isEmpty
 * @param {*} value The variable to test
 * @return {boolean}
 **/
export function isEmpty(value: unknown) {
	if (isArrayLike(value)) {
		return (<ArrayLike<unknown>>value).length === 0;
	} else if (isObject(value)) {
		for (const key in <object>value) {
			if (Object.prototype.hasOwnProperty.call(value, key)) {
				return false;
			}
		}

		return true;
	} else if (isString(value)) {
		return value === '';
	} else {
		return value === undefined || value === null;
	}
}
