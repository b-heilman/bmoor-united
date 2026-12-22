import {expect} from 'chai';

import {FieldNeed} from '@bmoor/schema';

import {converter} from '../converter.ts';
import {EnvironmentContext} from '../environment/context.ts';
import {hooks} from '../hooker.ts';
import {Model} from '../model.ts';
import {ModelContext} from '../model/context.ts';
import {Service} from '../service.ts';
import {types} from '../typing.ts';
import {BuilderGraphql} from './graphql.ts';

describe('@bmoor/schema :: BuilderGraphql', function () {
	it('should properly generate a json schema', function () {
		const ctx = new ModelContext(hooks, converter);
		const nexus = new EnvironmentContext(types);

		nexus.addService(
			new Service(
				new Model(ctx, {
					reference: 's-1',
					info: {
						foo: {
							primary: true,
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
							ref: 'foo',
						},
					],
				}),
				{
					adapter: {
						async create() {
							return null;
						},
						async read() {
							return null;
						},
						async update() {
							return null;
						},
						async delete() {
							return null;
						},
					},
					controller: {
						async canCreate(ctx, datums) {
							return datums;
						},
						async canRead(ctx, datums) {
							return datums;
						},
						async canUpdate(ctx, datums) {
							return datums;
						},
						async canDelete(ctx, datums) {
							return datums;
						},
					},
				},
				{},
			),
		);

		nexus.addService(
			new Service(
				new Model(ctx, {
					reference: 's-2',
					info: {
						hello: {
							primary: true,
							type: 'string',
						},
						world: {
							type: 'number',
						},
					},
					structure: [
						{
							ref: 'hello',
							path: 'hello',
						},
						{
							ref: 'world',
							path: 'world',
						},
					],
				}),
				{
					adapter: {
						async create() {
							return null;
						},
						async read() {
							return null;
						},
						async update() {
							return null;
						},
						async delete() {
							return null;
						},
					},
					controller: {
						async canCreate(ctx, datums) {
							return datums;
						},
						async canRead(ctx, datums) {
							return datums;
						},
						async canUpdate(ctx, datums) {
							return datums;
						},
						async canDelete(ctx, datums) {
							return datums;
						},
					},
					actions: {
						eins: {
							type: 'string',
						},
						zwei: {
							type: 'float',
						},
					},
				},
			),
		);

		nexus.addService(
			new Service(
				new Model(ctx, {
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
							ref: 'id',
							path: 'id',
						},
						{
							ref: 'otherId',
							path: 'otherId',
						},
						{
							ref: 'mount',
							path: 'mount',
						},
						{
							ref: 'parent',
							path: 'parent',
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
							reference: 'mount',
							type: 'toMany',
							mount: 'mount',
							fields: ['id'],
							other: 's-1',
							otherFields: ['foo'],
						},
					],
				}),
				{
					adapter: {
						async create() {
							return null;
						},
						async read() {
							return null;
						},
						async update() {
							return null;
						},
						async delete() {
							return null;
						},
					},
					controller: {
						async canCreate(ctx, datums) {
							return datums;
						},
						async canRead(ctx, datums) {
							return datums;
						},
						async canUpdate(ctx, datums) {
							return datums;
						},
						async canDelete(ctx, datums) {
							return datums;
						},
					},
				},
			),
		);

		const formatter = new BuilderGraphql(nexus);

		formatter.addSchema(nexus.getSchema('s-3'));

		expect(formatter.toJSON()).to.deep.equal({
			id: 'ID!',
			otherId: 'String!',
			'parent(hello: String, eins: String, zwei: Float)': 's2',
			'mount(foo: String)': '[s1]',
		});

		expect(formatter.toString().replace(/\s/g, '')).to.deep.equal(
			`
			type s3 {
			id: ID!
			otherId: String!
			parent(hello: String, eins: String, zwei: Float): s2
			mount(foo: String): [s1]
			}
		`.replace(/\s/g, ''),
		);
	});

	it('should properly generate a complex schema', function () {
		const ctx = new ModelContext(hooks, converter);
		const nexus = new EnvironmentContext(types);

		nexus.addService(
			new Service(
				new Model(ctx, {
					reference: 's-1',
					info: {
						bar: {
							primary: true,
							type: 'string',
						},
						world: {
							type: 'number',
						},
						drei: {
							type: 'float',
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
				{
					adapter: {
						async create() {
							return null;
						},
						async read() {
							return null;
						},
						async update() {
							return null;
						},
						async delete() {
							return null;
						},
					},
					controller: {
						async canCreate(ctx, datums) {
							return datums;
						},
						async canRead(ctx, datums) {
							return datums;
						},
						async canUpdate(ctx, datums) {
							return datums;
						},
						async canDelete(ctx, datums) {
							return datums;
						},
					},
				},
				{},
			),
		);

		const formatter = new BuilderGraphql(nexus);

		formatter.addSchema(nexus.getSchema('s-1'));

		expect(formatter.toJSON()).to.deep.equal({
			foo: {
				bar: 'ID!',
			},
			hello: {
				world: 'Float',
			},
			eins: {
				zwei: {
					drei: 'Float',
				},
			},
		});

		expect(formatter.toString()).to.deep.equal(
			`type s1 {
	foo: s1Foo
	hello: s1Hello
	eins: s1Eins
}
type s1Foo {
	bar: ID!
}
type s1Hello {
	world: Float
}
type s1Eins {
	zwei: s1EinsZwei
}
type s1EinsZwei {
	drei: Float
}`,
		);
	});
});
