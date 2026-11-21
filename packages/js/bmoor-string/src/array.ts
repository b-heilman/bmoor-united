import {get} from '@bmoor/object';

import type {PrettyArraySettings} from './array.interface.ts';
import {format} from './format.ts';

export function prettyArray(
	// eslint-disable-next-line  @typescript-eslint/no-explicit-any
	arr: any[],
	settings: PrettyArraySettings,
): string {
	const header = [];

	if (settings.header) {
		header.push(
			format(
				settings.heading || settings.header,
				settings.headerFormat || {},
			),
		);
	}

	for (const [key, column] of Object.entries(settings.columns)) {
		// headings are text, only borrow the column's layout
		header.push(
			format(column.heading || key, {
				type: 'string',
				length: column.length,
				align: column.align,
			}),
		);
	}

	return (
		'h:\t' +
		header.join(settings.separator) +
		'\n' +
		arr
			.map((value, index) => {
				const row = [];

				if (settings.header) {
					row.push(
						format(
							get(value, settings.header),
							settings.headerFormat || {},
						),
					);
				}

				for (const [key, column] of Object.entries(settings.columns)) {
					row.push(format(get(value, key), column));
				}

				return `${index}:\t${row.join(settings.separator)}`;
			})
			.join('\n')
	);
}
