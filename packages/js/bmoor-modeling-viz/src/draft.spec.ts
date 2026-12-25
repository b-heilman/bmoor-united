import {expect} from 'chai';

import type {ModelJSON} from '@bmoor/modeling';
import {Model, ModelContext, converter, hooks} from '@bmoor/modeling';
import {FieldNeed} from '@bmoor/schema';

import {
	addField,
	addRelationship,
	changeField,
	changeInfo,
	changeRelationship,
	checkDraft,
	createDraft,
	fromDraft,
	removeField,
	renameField,
	toDraft,
	toggleStructure,
} from './draft.ts';

describe('@bmoor/modeling-viz :: draft', function () {
	const ctx = new ModelContext(hooks, converter);
	const model: ModelJSON = {
		reference: 'post',
		info: {
			id: {
				type: 'string',
				primary: true,
			},
			authorId: {
				type: 'string',
				need: FieldNeed.required,
			},
			author: {
				type: 'json',
			},
			tags: {
				type: 'json',
				storage: 'string',
			},
			createdAt: {
				type: 'int',
			},
		},
		structure: [
			{
				path: 'id',
				ref: 'id',
			},
			{
				path: 'authorId',
				ref: 'authorId',
			},
			{
				path: 'author',
				ref: 'author',
			},
			{
				path: 'info.tags',
				ref: 'tags',
			},
			{
				path: 'createdAt',
				ref: 'createdAt',
			},
		],
		storage: [
			{
				path: 'key',
				ref: 'id',
			},
			{
				path: 'tags',
				ref: 'tags',
			},
		],
		hooks: {
			createdAt: 'createTimestamp',
		},
		relationships: [
			{
				reference: 'post-author',
				type: 'toOne',
				mount: 'author',
				fields: ['authorId'],
				other: 'author',
				otherFields: ['id'],
			},
		],
	};
	const author: ModelJSON = {
		reference: 'author',
		info: {
			id: {
				type: 'string',
				primary: true,
			},
		},
		structure: {
			id: 'id',
		},
	};

	function getKey(draft: ReturnType<typeof toDraft>, ref: string): string {
		return draft.fields.filter((field) => field.ref === ref)[0].key;
	}

	describe('toDraft', function () {
		it('should come back the same', function () {
			const res = fromDraft(toDraft(model));

			expect(res).to.deep.equal(model);
		});

		it('should read the json of a real model', function () {
			const res = fromDraft(
				toDraft(<ModelJSON>new Model(ctx, model).toJSON()),
			);

			expect(res).to.deep.equal(model);
		});

		it('should read a nested structure', function () {
			const res = fromDraft(
				toDraft({
					reference: 'nested',
					info: {
						id: {
							type: 'string',
							primary: true,
						},
						name: {
							type: 'string',
						},
						scores: {
							type: 'number',
						},
					},
					structure: {
						id: 'id',
						items: [
							{
								name: 'name',
							},
						],
						info: {
							scores: ['scores'],
						},
					},
				}),
			);

			expect(res.structure).to.deep.equal([
				{
					path: 'id',
					ref: 'id',
				},
				{
					path: 'items[].name',
					ref: 'name',
				},
				{
					path: 'info.scores[]',
					ref: 'scores',
				},
			]);
		});

		it('should keep what it does not know', function () {
			const custom = Object.assign({}, author, {
				metadata: true,
			});

			const res = fromDraft(toDraft(custom));

			expect('metadata' in res).to.equal(true);
		});
	});

	describe('createDraft', function () {
		it('should be a model already', function () {
			const res = createDraft('new');

			expect(checkDraft(res, [])).to.deep.equal([]);
			expect(new Model(ctx, fromDraft(res)).getReference()).to.equal(
				'new',
			);
		});
	});

	describe('renameField', function () {
		it('should take relationships along, but leave the paths', function () {
			const draft = toDraft(model);

			const res = fromDraft(
				renameField(draft, getKey(draft, 'authorId'), 'writerId'),
			);

			expect(res.relationships[0].fields).to.deep.equal(['writerId']);
			expect((<{path: string}[]>res.structure)[1]).to.deep.equal({
				path: 'authorId',
				ref: 'writerId',
			});
			expect(res.info.writerId).to.deep.equal(model.info.authorId);
			expect('authorId' in res.info).to.equal(false);
		});

		it('should name the path of a new field', function () {
			const draft = addField(toDraft(model));
			const key = draft.fields[5].key;

			const res = renameField(renameField(draft, key, 'na'), key, 'name');

			expect(res.fields[5].path).to.equal('name');
		});
	});

	describe('changeInfo', function () {
		it('should remove a setting that is undefined', function () {
			const draft = toDraft(model);

			const res = changeInfo(draft, getKey(draft, 'authorId'), {
				need: undefined,
			});

			expect(res.fields[1].info).to.deep.equal({
				type: 'string',
			});
			expect(model.info.authorId.need).to.equal(FieldNeed.required);
		});
	});

	describe('toggleStructure', function () {
		it('should start out like the model', function () {
			const res = fromDraft(
				toggleStructure(toDraft(author), 'external', true),
			);

			expect(res.external).to.deep.equal([
				{
					path: 'id',
					ref: 'id',
				},
			]);
		});

		it('should take the types along when it is turned off', function () {
			const res = fromDraft(
				toggleStructure(toDraft(model), 'storage', false),
			);

			expect('storage' in res).to.equal(false);
			expect(res.info.tags).to.deep.equal({
				type: 'json',
			});
		});
	});

	describe('checkDraft', function () {
		it('should have nothing to say about a good model', function () {
			const res = checkDraft(toDraft(model), [author]);

			expect(res).to.deep.equal([]);
		});

		it('should find what is wrong with the fields', function () {
			let draft = addField(addField(toDraft(author)));
			const [id, first, second] = draft.fields.map((field) => field.key);

			draft = changeInfo(draft, id, {
				primary: undefined,
			});
			draft = changeField(draft, second, {
				ref: 'id',
				path: 'names[]',
				storage: 'names',
			});

			const res = checkDraft(draft, []);

			expect(res).to.deep.equal([
				{
					key: null,
					message: 'the model needs a primary field',
				},
				{
					key: id,
					message: 'another field has this name',
				},
				{
					key: first,
					message: 'the field needs a name',
				},
				{
					key: first,
					message: 'the field needs a path',
				},
				{
					key: second,
					message: 'another field has this name',
				},
				{
					key: second,
					message: 'the storage path needs the same lists',
				},
			]);
		});

		it('should find what is wrong with a relationship', function () {
			const draft = addRelationship(toDraft(author));
			const key = draft.relationships[0].key;
			const half = changeRelationship(draft, key, {
				reference: 'author-posts',
				other: 'post',
				fields: ['id'],
				otherFields: ['wrong'],
			});

			const res = [
				checkDraft(draft, [model]).map((issue) => issue.message),
				checkDraft(half, [model]).map((issue) => issue.message),
				// it might get added later
				checkDraft(half, []).map((issue) => issue.message),
			];

			expect(res).to.deep.equal([
				[
					'the relationship needs a name',
					'the relationship needs another model',
				],
				['the other model does not have that field'],
				[],
			]);
		});

		it('should notice a removed field', function () {
			const draft = toDraft(model);

			const res = checkDraft(
				removeField(draft, getKey(draft, 'authorId')),
				[author],
			);

			expect(res.map((issue) => issue.message)).to.deep.equal([
				'the relationship needs fields on both sides',
			]);
		});
	});
});
