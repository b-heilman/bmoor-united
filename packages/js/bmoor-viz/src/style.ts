import type {CSSProperties} from 'react';

// how a component hands a value to its style sheet, react's own type has no css variables
export function toStyle(
	variables: Record<`--viz-${string}`, string | number>,
): CSSProperties {
	return <CSSProperties>variables;
}
