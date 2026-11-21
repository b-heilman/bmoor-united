import {expect} from 'chai';

import {pearsonCorrelation} from './index.ts';

describe('@bmoor/stats', function () {
	describe('pearsonCorrelation', function () {
		it('should calculate correlation', function () {
			expect(pearsonCorrelation([1, 2, 3], [2, 4, 6]).toFixed(6)).to.equal(
				'1.000000',
			);
			expect(pearsonCorrelation([1, 2, 3], [6, 4, 2]).toFixed(6)).to.equal(
				'-1.000000',
			);
		});

		it('should fail on mismatched lengths', function () {
			let failed = false;
			try {
				pearsonCorrelation([1, 2, 3], [1, 2, 3, 4]);
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});

		it('should return NaN when correlation is undefined', function () {
			expect(Number.isNaN(pearsonCorrelation([1], [1]))).to.equal(true);
			expect(
				Number.isNaN(pearsonCorrelation([1, 1, 1], [1, 2, 3])),
			).to.equal(true);
		});
	});
});
