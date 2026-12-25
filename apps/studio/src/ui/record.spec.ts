import {expect} from 'chai';

import type {ModelJSON} from '@bmoor/modeling';

import {
	getColumns,
	getKey,
	getRef,
	makeTemplate,
	readPath,
} from './record.ts';

describe('@bmoor/studio :: record', function () {
	const model: ModelJSON = {
		reference: 'post',
		info: {
			id: {
				type: 'string',
				primary: true,
			},
			views: {
				type: 'int',
			},
			tag: {
				type: 'string',
			},
			color: {
				type: 'string',
			},
			author: {
				type: 'json',
			},
			createdAt: {
				type: 'timestamp_ms',
			},
		},
		structure: {
			meta: {
				id: 'id',
				views: 'views',
			},
			tags: [
				{
					name: 'tag',
					color: 'color',
				},
			],
			author: 'author',
			createdAt: 'createdAt',
		},
		hooks: {
			createdAt: 'createTimestamp',
		},
		relationships: [
			{
				reference: 'post-author',
				type: 'toOne',
				mount: 'author',
				fields: ['id'],
				other: 'author',
				otherFields: ['id'],
			},
		],
	};
	const record = {
		meta: {
			id: 'a',
			views: 5,
		},
		tags: [
			{
				name: 'red',
			},
			{
				name: 'blue',
			},
		],
	};

	describe('getColumns', function () {
		it('should leave out mounts', function () {
			const res = getColumns(model);

			expect(res.map(({path}) => path)).to.deep.equal([
				'meta.id',
				'meta.views',
				'tags[].name',
				'tags[].color',
				'createdAt',
			]);
		});
	});

	describe('readPath', function () {
		it('should read through lists', function () {
			const res = [
				readPath(record, 'meta.views'),
				readPath(record, 'tags[].name'),
				readPath(record, 'nope.at.all'),
			];

			expect(res).to.deep.equal([5, ['red', 'blue'], undefined]);
		});
	});

	describe('getRef', function () {
		it('should only have the primary fields', function () {
			const res = getRef(model, record);

			expect(res).to.deep.equal({
				meta: {
					id: 'a',
				},
			});
			expect(getKey(model, record)).to.equal('{"meta":{"id":"a"}}');
		});
	});

	describe('makeTemplate', function () {
		it('should have every field you can fill in', function () {
			const res = makeTemplate(model);

			expect(res).to.deep.equal({
				meta: {
					id: null,
					views: null,
				},
				tags: [
					{
						name: null,
						color: null,
					},
				],
			});
		});
	});
});
