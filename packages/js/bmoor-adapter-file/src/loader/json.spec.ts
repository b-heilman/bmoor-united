import {expect} from 'chai';

import {JsonLoader} from './json.ts';

describe('@bmoor/adapter-file :: JsonLoader', function () {
	const loader = new JsonLoader();

	describe('::serialize', function () {
		it('should spread rows over lines', async function () {
			const res = await loader.serialize({
				rows: [
					{
						id: 'a',
					},
				],
			});

			expect(new TextDecoder().decode(res)).to.equal(
				'[\n  {\n    "id": "a"\n  }\n]\n',
			);
		});
	});

	describe('::parse', function () {
		it('should fail when it is not a list', async function () {
			let failed = false;
			try {
				await loader.parse(new TextEncoder().encode('{"id": "a"}'));
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});
	});
});
