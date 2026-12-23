import type {FileAdapterSettings} from '@bmoor/adapter-file';

import type {S3StoreSettings} from './store.interface.ts';

export interface S3AdapterSettings
	extends S3StoreSettings, Omit<FileAdapterSettings, 'store'> {}
