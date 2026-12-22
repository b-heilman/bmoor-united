import {expect} from 'chai';

import {Dictionary} from '../dictionary.ts';
import {FieldNeed} from '../field.interface.ts';
import {Schema} from '../schema.ts';
import type {TypingAlias} from '../typing.interface.ts';
import {types} from '../typing.ts';
import {generateTypescript} from './typescript.ts';

describe('@bmoor/schema :: BuilderTypescript', function () {
	let env: Dictionary<TypingAlias>;

	beforeEach(function () {
		env = new Dictionary<TypingAlias>(types);
	});

	it('should properly generate a json schema', function () {
		env.addSchema(
			new Schema({
				reference: 's-3',
				info: {
					id: {
						primary: true,
						type: 'string',
					},
					otherId: {
						need: FieldNeed.required,
						type: 'string',
					},
				},
				structure: [
					{
						path: 'id',
						ref: 'id',
					},
					{
						path: 'otherId',
						ref: 'otherId',
					},
				],
			}),
		);

		expect(
			generateTypescript(env, env.getSchema('s-3'))
				.toString()
				.replace(/\s/g, ''),
		).to.deep.equal(
			`
			interface s3 {
			id: string
			otherId: string
			}
		`.replace(/\s/g, ''),
		);
	});

	it('should write mounts as the schema they hold', function () {
		env.addSchema(
			new Schema({
				reference: 's-1',
				info: {
					foo: {
						type: 'string',
					},
					bar: {
						type: 'number',
					},
				},
				structure: [
					{
						path: 'foo',
						ref: 'foo',
					},
					{
						path: 'bar',
						ref: 'bar',
					},
				],
			}),
		);

		env.addSchema(
			new Schema({
				reference: 's-2',
				info: {
					hello: {
						type: 'string',
					},
					world: {
						type: 'number',
					},
				},
				structure: [
					{
						path: 'hello',
						ref: 'hello',
					},
					{
						path: 'world',
						ref: 'world',
					},
				],
			}),
		);

		env.addSchema(
			new Schema({
				reference: 's-3',
				info: {
					id: {
						primary: true,
						type: 'string',
					},
					otherId: {
						need: FieldNeed.required,
						type: 'string',
					},
					mount: {
						type: 'object',
						isMany: true,
					},
					parent: {
						type: 'object',
					},
				},
				structure: [
					{
						path: 'id',
						ref: 'id',
					},
					{
						path: 'otherId',
						ref: 'otherId',
					},
					{
						path: 'mount',
						ref: 'mount',
					},
					{
						path: 'parent',
						ref: 'parent',
					},
				],
				relationships: [
					{
						reference: 'parent',
						type: 'toOne',
						mount: 'parent',
						fields: ['otherId'],
						other: 's-2',
						otherFields: ['hello'],
					},
					{
						reference: 'children',
						type: 'toMany',
						mount: 'mount',
						fields: ['id'],
						other: 's-1',
						otherFields: ['foo'],
					},
				],
			}),
		);

		expect(
			generateTypescript(env, env.getSchema('s-3'))
				.toString()
				.replace(/\s/g, ''),
		).to.deep.equal(
			`
			interface s3 {
			id: string
			otherId: string
			mount: s1[]
			parent: s2
			}
		`.replace(/\s/g, ''),
		);
	});

	it('should properly generate a complex schema', function () {
		env.addSchema(
			new Schema({
				reference: 's-1',
				info: {
					bar: {
						type: 'string',
						primary: true,
					},
					world: {
						type: 'number',
						need: FieldNeed.nullable,
					},
					drei: {
						type: 'float',
						need: FieldNeed.optional,
					},
				},
				structure: [
					{
						path: 'foo.bar',
						ref: 'bar',
					},
					{
						path: 'hello.world',
						ref: 'world',
					},
					{
						path: 'eins.zwei.drei',
						ref: 'drei',
					},
				],
			}),
		);

		expect(
			generateTypescript(env, env.getSchema('s-1'))
				.toString()
				.replace(/\s/g, ''),
		).to.deep.equal(
			`interface s1 {
				foo: s1Foo
				hello: s1Hello
				eins: s1Eins
			}
			interface s1Foo {
				bar: string
			}
			interface s1Hello {
				world: number|null
			}
			interface s1Eins {
				zwei: s1EinsZwei
			}
			interface s1EinsZwei {
				drei?: number
			}`.replace(/\s/g, ''),
		);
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
					need: FieldNeed.nullable,
				},
				labels: {
					type: 'string',
					need: FieldNeed.optional,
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

		expect(generateTypescript(env, schema)).to.equal(`interface s1 {
	items: s1Items[]
	labels?: string[]
	grid: s1Grid[][]
}
interface s1Items {
	info: s1ItemsInfo
	tags: string[]|null
}
interface s1ItemsInfo {
	name: string
}
interface s1Grid {
	cell: number
}`);
	});
});
