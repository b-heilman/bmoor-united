import {FileAdapter} from '@bmoor/adapter-file';
import type {ServiceAdapterGenerics} from '@bmoor/modeling';

import type {S3AdapterSettings} from './adapter.interface.ts';
import {S3Store} from './store.ts';

// a file adapter that keeps its files in s3, reading and writing them is all the same
export class S3Adapter<
	AdapterT extends ServiceAdapterGenerics = ServiceAdapterGenerics,
> extends FileAdapter<AdapterT> {
	constructor(settings: S3AdapterSettings) {
		super(
			Object.assign({}, settings, {
				store: new S3Store(settings),
			}),
		);
	}
}
