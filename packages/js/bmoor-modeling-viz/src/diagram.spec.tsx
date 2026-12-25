import {renderToStaticMarkup} from 'react-dom/server';

import {expect} from 'chai';

import type {SchemaJSON} from '@bmoor/schema';

import {
	ModelEditor,
	SchemaDiagram,
	buildDiagram,
	createDraft,
} from './index.ts';

function nothing() {
	return null;
}

describe('@bmoor/modeling-viz :: diagram', function () {
	const schemas: SchemaJSON[] = [
		{
			reference: 'author',
			info: {
				id: {
					type: 'string',
					primary: true,
				},
				name: {
					type: 'string',
				},
			},
			structure: {
				id: 'id',
				names: ['name'],
			},
			relationships: [
				{
					reference: 'author-posts',
					type: 'toMany',
					fields: ['id'],
					other: 'post',
					otherFields: ['authorId'],
				},
			],
		},
		{
			reference: 'post',
			info: {
				id: {
					type: 'string',
					primary: true,
				},
				authorId: {
					type: 'string',
					truth: {
						schema: 'author',
						field: 'id',
					},
				},
			},
			structure: {
				id: 'id',
				authorId: 'authorId',
			},
			relationships: [
				{
					reference: 'post-topic',
					type: 'toOne',
					fields: ['id'],
					other: 'topic',
					otherFields: ['id'],
				},
			],
		},
		{
			reference: 'summary',
			structure: [
				{
					path: 'name',
					source: {
						schema: 'author',
						field: 'name',
					},
				},
				{
					path: 'total',
					info: {
						type: 'number',
					},
					method: 'sum',
					arguments: [
						{
							schema: 'post',
							field: 'id',
						},
						1,
					],
				},
			],
		},
	];

	describe('buildDiagram', function () {
		it('should link relationships, truths and sources', function () {
			const res = buildDiagram(schemas);

			expect(
				res.links.map(({from, to, end, isDashed}) => ({
					from,
					to,
					end,
					isDashed,
				})),
			).to.deep.equal([
				{
					from: 'author',
					to: 'post',
					end: 'many',
					isDashed: undefined,
				},
				{
					from: 'post',
					to: 'topic',
					end: 'arrow',
					isDashed: undefined,
				},
				{
					from: 'post',
					to: 'author',
					end: undefined,
					isDashed: true,
				},
				{
					from: 'summary',
					to: 'author',
					end: undefined,
					isDashed: true,
				},
				{
					from: 'summary',
					to: 'post',
					end: undefined,
					isDashed: true,
				},
			]);
		});

		it('should add a card for what is missing', function () {
			const res = buildDiagram(schemas).nodes;

			expect(
				res.map(({ref, isMissing, isSynthetic}) => [
					ref,
					isMissing,
					isSynthetic,
				]),
			).to.deep.equal([
				['author', false, false],
				['post', false, false],
				['summary', false, true],
				['topic', true, false],
			]);
		});

		it('should show a list in the type', function () {
			const res = buildDiagram(schemas).nodes[0].rows;

			expect(res.map(({path, type}) => [path, type])).to.deep.equal([
				['id', 'string'],
				['names[]', 'string[]'],
			]);
		});
	});

	describe('SchemaDiagram', function () {
		it('should render every schema', function () {
			const res = renderToStaticMarkup(
				<SchemaDiagram schemas={schemas} />,
			);

			expect(res.split('class="viz-node"').length - 1).to.equal(4);
		});
	});

	describe('ModelEditor', function () {
		it('should render a new model', function () {
			const res = renderToStaticMarkup(
				<ModelEditor
					draft={createDraft()}
					schemas={schemas}
					types={['string']}
					onChange={nothing}
				/>,
			);

			expect(res.includes('the model needs a name')).to.equal(true);
		});
	});
});
