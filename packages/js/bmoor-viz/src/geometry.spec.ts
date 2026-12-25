import {expect} from 'chai';

import {fitBounds, getEdgePoint, zoomAt} from './geometry.ts';
import {drawLink} from './link-path.ts';

describe('@bmoor/viz :: geometry', function () {
	describe('fitBounds', function () {
		it('should center and shrink to fit', function () {
			const res = fitBounds(
				{
					left: 0,
					top: 0,
					right: 200,
					bottom: 100,
				},
				{
					width: 164,
					height: 164,
				},
			);

			expect(res).to.deep.equal({
				x: 32,
				y: 57,
				scale: 0.5,
			});
		});

		it('should start at the origin without anything to fit', function () {
			const res = fitBounds(null, {
				width: 100,
				height: 100,
			});

			expect(res).to.deep.equal({
				x: 0,
				y: 0,
				scale: 1,
			});
		});
	});

	describe('zoomAt', function () {
		it('should keep the point where it is', function () {
			const res = zoomAt(
				{
					x: 10,
					y: 20,
					scale: 1,
				},
				{
					x: 110,
					y: 120,
				},
				2,
			);

			expect(res).to.deep.equal({
				x: -90,
				y: -80,
				scale: 2,
			});
		});
	});

	describe('getEdgePoint', function () {
		it('should stop at the closest side', function () {
			const size = {
				width: 20,
				height: 10,
			};
			const middle = {
				x: 0,
				y: 0,
			};

			const res = [
				getEdgePoint(middle, size, {
					x: 100,
					y: 0,
				}),
				getEdgePoint(middle, size, {
					x: 0,
					y: -100,
				}),
				getEdgePoint(middle, size, middle),
			];

			expect(res).to.deep.equal([
				{
					x: 10,
					y: 0,
				},
				{
					x: 0,
					y: -5,
				},
				{
					x: 0,
					y: 0,
				},
			]);
		});
	});

	describe('drawLink', function () {
		const a = {
			ref: 'a',
			width: 20,
			height: 20,
		};
		const b = {
			ref: 'b',
			width: 20,
			height: 20,
		};
		const link = {
			ref: 'a-b',
			from: 'a',
			to: 'b',
			fromOffset: 5,
		};
		const left = {
			x: 0,
			y: 0,
		};
		const right = {
			x: 100,
			y: 0,
		};

		it('should draw a line between the sides', function () {
			const res = drawLink(link, a, b, left, right, 'line');

			expect(res).to.deep.equal({
				path: 'M 10 0 L 90 0',
				label: {
					x: 50,
					y: 0,
				},
			});
		});

		it('should leave a card on the side it is going', function () {
			const res = [
				drawLink(link, a, b, left, right, 'curve').path,
				drawLink(link, a, b, right, left, 'curve').path,
			];

			expect(res).to.deep.equal([
				'M 10 5 C 50 5 50 0 90 0',
				'M 90 5 C 50 5 50 0 10 0',
			]);
		});

		it('should loop back to itself', function () {
			const res = drawLink(link, a, a, left, left, 'line').path;

			expect(res).to.equal('M 10 5 C 50 5 50 0 10 0');
		});
	});
});
