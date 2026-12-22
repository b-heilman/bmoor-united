import {expect} from 'chai';

import {Dictionary} from '../dictionary.ts';
import {Schema} from '../schema.ts';
import type {TypingAlias} from '../typing.interface.ts';
import {types} from '../typing.ts';
import {generateJsonSchema} from './jsonschema.ts';

describe('@bmoor/schema :: BuilderJSONSchema', function () {
	let env: Dictionary<TypingAlias>;

	beforeEach(function () {
		env = new Dictionary<TypingAlias>(types);
	});

	it('should properly generate a json schema', function () {
		const schema = new Schema({
			reference: 'test',
			info: {
				'f-1': {
					type: 'string',
				},
				'f-2': {
					type: 'number',
				},
				'f-3': {
					type: 'number',
				},
				'f-4': {
					type: 'string',
					isMany: true,
				},
			},
			structure: [
				{
					ref: 'f-1',
					path: 'foo.bar',
				},
				{
					ref: 'f-2',
					path: 'foo.bar2',
				},
				{
					ref: 'f-3',
					path: 'hello[].world',
				},
				{
					ref: 'f-4',
					path: 'hello[].other_world[]',
				},
			],
		});

		expect(generateJsonSchema(env, schema)).to.deep.equal({
			type: 'object',
			properties: {
				foo: {
					type: 'object',
					properties: {
						bar: {
							type: 'string',
						},
						bar2: {
							type: 'number',
						},
					},
				},

				hello: {
					type: 'array',
					items: {
						type: 'object',
						properties: {
							world: {
								type: 'number',
							},
							other_world: {
								type: 'array',
								items: {
									type: 'string',
								},
							},
						},
					},
				},
			},
		});
	});

	it('should write lists', function () {
		const schema = new Schema({
			reference: 's-1',
			info: {
				name: {
					type: 'string',
				},
				tags: {
					type: 'string',
					isMany: true,
				},
				labels: {
					type: 'string',
				},
				cell: {
					type: 'number',
				},
			},
			structure: [
				{
					path: 'items[].info.name',
					ref: 'name',
				},
				{
					path: 'items[].tags',
					ref: 'tags',
				},
				{
					path: 'labels[]',
					ref: 'labels',
				},
				{
					path: 'grid[][].cell',
					ref: 'cell',
				},
			],
		});

		expect(generateJsonSchema(env, schema)).to.deep.equal({
			type: 'object',
			properties: {
				items: {
					type: 'array',
					items: {
						type: 'object',
						properties: {
							info: {
								type: 'object',
								properties: {
									name: {
										type: 'string',
									},
								},
							},
							tags: {
								type: 'array',
								items: {
									type: 'string',
								},
							},
						},
					},
				},
				labels: {
					type: 'array',
					items: {
						type: 'string',
					},
				},
				grid: {
					type: 'array',
					items: {
						type: 'array',
						items: {
							type: 'object',
							properties: {
								cell: {
									type: 'number',
								},
							},
						},
					},
				},
			},
		});
	});
});
