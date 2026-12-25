import {renderToStaticMarkup} from 'react-dom/server';

import {expect} from 'chai';

import {NodeLink, SelectField, Table} from './index.ts';

function nothing() {
	return null;
}

describe('@bmoor/viz :: components', function () {
	describe('NodeLink', function () {
		it('should draw what has a position, and the links between', function () {
			const res = renderToStaticMarkup(
				<NodeLink
					label="Test"
					nodes={[
						{
							ref: 'a',
							width: 10,
							height: 10,
						},
						{
							ref: 'b',
							width: 10,
							height: 10,
						},
						{
							ref: 'lost',
							width: 10,
							height: 10,
						},
					]}
					links={[
						{
							ref: 'one',
							from: 'a',
							to: 'b',
						},
						{
							ref: 'two',
							from: 'a',
							to: 'lost',
						},
					]}
					positions={
						new Map([
							[
								'a',
								{
									x: 0,
									y: 0,
								},
							],
							[
								'b',
								{
									x: 50,
									y: 0,
								},
							],
						])
					}
					renderNode={(node) => <text>{node.ref}</text>}
				/>,
			);

			expect(res.split('class="viz-node"').length - 1).to.equal(2);
			expect(res.split('class="viz-link"').length - 1).to.equal(1);
			expect(res.includes('lost')).to.equal(false);
		});
	});

	describe('SelectField', function () {
		it('should keep showing a value that is not an option', function () {
			const res = renderToStaticMarkup(
				<SelectField
					label="Type"
					value="uuid"
					options={['string']}
					onChange={nothing}
				/>,
			);

			expect(
				res.includes('<option value="uuid" selected="">uuid (unknown)'),
			).to.equal(true);
		});
	});

	describe('Table', function () {
		it('should say so when there are no rows', function () {
			const res = renderToStaticMarkup(
				<Table
					label="Test"
					columns={[]}
					rows={[]}
					getKey={String}
					empty="No records"
				/>,
			);

			expect(res.includes('No records')).to.equal(true);
		});
	});
});
