export interface StoreFile {
	content: Uint8Array;
	version: string; // changes whenever the content does
}

export interface StoreInterface {
	// null when there is no file
	read(path: string): Promise<StoreFile>;
	// only writes if the file is still at this version, null means there isn't a file yet.
	// Returns false when somebody else got there first
	write(
		path: string,
		content: Uint8Array,
		version: string,
	): Promise<boolean>;
}
