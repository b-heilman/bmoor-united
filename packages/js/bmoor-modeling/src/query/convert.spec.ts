import {expect} from 'chai';

import {convertPath} from './convert.ts';

describe('@bmoor/modeling :: query/convert', function () {
	describe('convertPath', function () {
		it('should convert every item of lists in lists', function () {
			const root = {
				a: [
					{
						b: [1, 2],
						c: 3,
					},
					{
						b: null,
					},
				],
			};
			const res = convertPath(root, 'a[].b[]', (value) => [value]);

			expect(res).to.deep.equal({
				a: [
					{
						b: [[1], [2]],
						c: 3,
					},
					{
						b: [null],
					},
				],
			});
			expect(root.a[0].b).to.deep.equal([1, 2]);
		});

		it('should leave out what is not there', function () {
			const root = {
				a: null,
			};
			const res = convertPath(root, 'a.b', () => 1);

			expect(res).to.deep.equal({
				a: null,
			});
		});
	});
});
