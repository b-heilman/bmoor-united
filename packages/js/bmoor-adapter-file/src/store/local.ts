import {createHash, randomUUID} from 'node:crypto';
import {
	mkdir,
	readFile,
	rename,
	rm,
	stat,
	writeFile,
} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';

import type {StoreFile, StoreInterface} from '../store.interface.ts';

// a lock is only held for a read and a rename, any older and its process died
const STALE_LOCK = 10000;

async function lock(path: string): Promise<void> {
	let locked = false;

	while (!locked) {
		try {
			// wx fails when the file is already there
			await writeFile(path, '', {flag: 'wx'});
			locked = true;
		} catch (ex) {
			if ((<{code?: string}>ex).code !== 'EEXIST') {
				throw ex;
			}

			// it can be gone again by now, then there's no age to check
			const info = await stat(path).catch(() => null);
			if (info && Date.now() - info.mtimeMs > STALE_LOCK) {
				await rm(path, {force: true});
			} else {
				await pause(5);
			}
		}
	}
}

export class LocalStore implements StoreInterface {
	root: string;

	constructor(root: string) {
		this.root = root;
	}

	async read(path: string): Promise<StoreFile> {
		let content = null;
		try {
			content = await readFile(join(this.root, path));
		} catch (ex) {
			if ((<{code?: string}>ex).code !== 'ENOENT') {
				throw ex;
			}
		}

		if (content) {
			return {
				content,
				version: createHash('sha256').update(content).digest('hex'),
			};
		} else {
			return null;
		}
	}

	async write(
		path: string,
		content: Uint8Array,
		version: string,
	): Promise<boolean> {
		const target = join(this.root, path);
		const temp = `${target}.${randomUUID()}.tmp`;

		await mkdir(dirname(target), {recursive: true});

		// written to the side and renamed, so nobody ever reads half a file
		try {
			await writeFile(temp, content);

			// a file system has no conditional write, so nobody else can write between the
			// check and the rename
			await lock(target + '.lock');
			try {
				const current = await this.read(path);
				const matches = (current ? current.version : null) === version;

				if (matches) {
					await rename(temp, target);
				}

				return matches;
			} finally {
				await rm(target + '.lock', {force: true});
			}
		} finally {
			await rm(temp, {force: true});
		}
	}
}
