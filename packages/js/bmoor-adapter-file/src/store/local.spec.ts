import {expect} from 'chai';
import {
	mkdir,
	mkdtemp,
	readdir,
	rm,
	utimes,
	writeFile,
} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

import {LocalStore} from './local.ts';

describe('@bmoor/adapter-file :: LocalStore', function () {
	const one = new TextEncoder().encode('one');
	const two = new TextEncoder().encode('two');

	let root: string;
	let store: LocalStore;

	beforeEach(async function () {
		root = await mkdtemp(join(tmpdir(), 'adapter-file-'));
		store = new LocalStore(join(root, 'data'));
	});

	afterEach(async function () {
		await rm(root, {
			recursive: true,
		});
	});

	describe('::read', function () {
		it('should return null without a file', async function () {
			const res = await store.read('post.json');

			expect(res).to.equal(null);
		});
	});

	describe('::write', function () {
		it('should create the file and its folder', async function () {
			const res = await store.write('post.json', one, null);

			expect(res).to.equal(true);

			const file = await store.read('post.json');

			expect(new TextDecoder().decode(file.content)).to.equal('one');
		});

		it('should only write over the version that was read', async function () {
			await store.write('post.json', one, null);

			const file = await store.read('post.json');
			const res = [
				await store.write('post.json', two, null),
				await store.write('post.json', two, 'something else'),
				await store.write('post.json', two, file.version),
				await store.write('post.json', one, file.version),
			];

			expect(res).to.deep.equal([false, false, true, false]);
		});

		it('should let only one of many writes through', async function () {
			const writes = [];
			for (let i = 0; i < 20; i++) {
				writes.push(store.write('post.json', one, null));
			}

			const res = await Promise.all(writes);

			expect(res.filter((saved) => saved).length).to.equal(1);
		});

		it('should get past the lock of a process that died', async function () {
			const path = join(root, 'data', 'post.json.lock');
			const old = new Date(Date.now() - 60000);

			await mkdir(join(root, 'data'));
			await writeFile(path, '');
			await utimes(path, old, old);

			const res = await store.write('post.json', one, null);

			expect(res).to.equal(true);
		});

		it('should not leave other files behind', async function () {
			await store.write('post.json', one, null);
			await store.write('post.json', two, null);

			const res = await readdir(join(root, 'data'));

			expect(res).to.deep.equal(['post.json']);
		});
	});
});
