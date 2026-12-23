import type {LoaderInterface} from './loader.interface.ts';
import type {StoreInterface} from './store.interface.ts';

export interface FileAdapterSettings {
	store: StoreInterface;
	extension?: string; // for models that aren't in files, json by default
	files?: Record<string, string>; // model reference => file name
	loaders?: Record<string, LoaderInterface>; // extension (csv.gz works too) => loader, adds to or replaces mine
	retries?: number; // how often to redo a write that lost to another process
}
