import {Readable} from 'stream';

import {stringify as libStringify} from '../lib/stringify.ts';

export function stringify(tgt) {
	let read = false;
	return new Readable({
		read() {
			if (!read) {
				read = true;

				libStringify(tgt, (str) => {
					this.push(str);
				}).then(
					() => {
						this.push(null);
					},
					(ex) => {
						this.destroy(ex);
					},
				);
			}
		},
	});
}
