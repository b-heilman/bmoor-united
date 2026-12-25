import {expect} from 'chai';

import {getBounds} from './geometry.ts';
import {layoutForce} from './layout/force.ts';
import {layoutLayers} from './layout/layers.ts';
import type {
	NodeLinkLink,
	NodeLinkNode,
	Positions,
} from './node-link.interface.ts';

function makeNodes(refs: string[]): NodeLinkNode[] {
	return refs.map((ref) => ({
		ref,
		width: 100,
		height: 40,
	}));
}

function makeLinks(pairs: string[]): NodeLinkLink[] {
	return pairs.map((pair) => {
		const [from, to] = pair.split('>');

		return {
			ref: pair,
			from,
			to,
		};
	});
}

function countOverlaps(nodes: NodeLinkNode[], positions: Positions) {
	let rtn = 0;

	for (let i = 0, c = nodes.length; i < c; i++) {
		for (let j = i + 1; j < c; j++) {
			const a = positions.get(nodes[i].ref);
			const b = positions.get(nodes[j].ref);

			if (Math.abs(a.x - b.x) < 100 && Math.abs(a.y - b.y) < 40) {
				rtn++;
			}
		}
	}

	return rtn;
}

describe('@bmoor/viz :: layout', function () {
	describe('layoutLayers', function () {
		it('should put what is pointed at to the right', function () {
			const nodes = makeNodes(['c', 'a', 'b']);

			const res = layoutLayers(
				nodes,
				makeLinks(['a>b', 'b>c', 'a>c']),
			).positions;

			expect(res.get('a').x < res.get('b').x).to.equal(true);
			expect(res.get('b').x < res.get('c').x).to.equal(true);
			expect(countOverlaps(nodes, res)).to.equal(0);
		});

		it('should leave room for a link that skips a column', function () {
			const res = layoutLayers(
				makeNodes(['a', 'b', 'c']),
				makeLinks(['a>b', 'b>c', 'a>c']),
			);

			const {x, y} = res.positions.get('b');
			const turns = res.turns.get('a>c');

			expect(res.positions.size).to.equal(3);
			expect(turns.map((turn) => turn.x)).to.deep.equal([x - 50, x + 50]);
			expect(Math.abs(turns[0].y - y) > 20).to.equal(true);
		});

		it('should place every node of a loop', function () {
			const nodes = makeNodes(['a', 'b', 'c']);

			const res = layoutLayers(
				nodes,
				makeLinks(['a>b', 'b>c', 'c>a', 'b>b']),
			).positions;

			expect(Array.from(res.keys()).sort()).to.deep.equal(['a', 'b', 'c']);
			expect(countOverlaps(nodes, res)).to.equal(0);
		});

		it('should put what has no links underneath', function () {
			const nodes = makeNodes(['a', 'b', 'c', 'd']);

			const res = layoutLayers(
				nodes,
				makeLinks(['a>b', 'c>missing']),
			).positions;

			expect(res.get('c').y > res.get('a').y).to.equal(true);
			expect(res.get('c').y).to.equal(res.get('d').y);
			expect(countOverlaps(nodes, res)).to.equal(0);
		});

		it('should have nothing to place without nodes', function () {
			const res = layoutLayers([], []).positions;

			expect(res.size).to.equal(0);
			expect(getBounds([], res)).to.equal(null);
		});
	});

	describe('layoutForce', function () {
		const refs = [];
		const pairs = [];
		for (let i = 0; i < 30; i++) {
			refs.push('n' + i);

			if (i) {
				pairs.push(`n${i}>n${Math.floor((i - 1) / 3)}`);
			}
		}

		it('should give the same result every time', function () {
			const res = layoutForce(makeNodes(refs), makeLinks(pairs));

			expect(Array.from(res)).to.deep.equal(
				Array.from(layoutForce(makeNodes(refs), makeLinks(pairs))),
			);
		});

		it('should keep nodes apart', function () {
			const nodes = makeNodes(refs);

			const res = countOverlaps(
				nodes,
				layoutForce(nodes, makeLinks(pairs)),
			);

			expect(res).to.equal(0);
		});
	});
});
