import {expect} from 'chai';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {createServer, request} from 'node:http';
import type {Server} from 'node:http';
import type {AddressInfo} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

import type {ContextualError} from '@bmoor/error';
import type {ModelJSON} from '@bmoor/modeling';
import {FieldNeed} from '@bmoor/schema';

import {buildListener} from './http.ts';
import {Studio} from './studio.ts';

async function getCode(fn: () => Promise<unknown>): Promise<string> {
	let rtn = null;

	try {
		await fn();
	} catch (ex) {
		rtn = (<ContextualError>ex).contexts[0].code;
	}

	return rtn;
}

describe('@bmoor/studio :: server', function () {
	const author: ModelJSON = {
		reference: 'author',
		info: {
			id: {
				type: 'string',
				primary: true,
			},
			name: {
				type: 'string',
				need: FieldNeed.required,
			},
			posts: {
				type: 'json',
			},
		},
		structure: {
			id: 'id',
			name: 'name',
			posts: 'posts',
		},
		relationships: [
			{
				reference: 'author-posts',
				type: 'toMany',
				mount: 'posts',
				fields: ['id'],
				other: 'post',
				otherFields: ['authorId'],
			},
		],
	};
	const post: ModelJSON = {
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
			title: {
				type: 'string',
			},
			views: {
				type: 'int',
			},
			tag: {
				type: 'string',
			},
		},
		structure: {
			id: 'id',
			authorId: 'authorId',
			info: {
				title: 'title',
				views: 'views',
			},
			tags: [
				{
					name: 'tag',
				},
			],
		},
	};

	let folder: string;
	let studio: Studio;

	beforeEach(async function () {
		folder = await mkdtemp(join(tmpdir(), 'studio-'));
		studio = new Studio(folder);
		await studio.load();
	});

	afterEach(async function () {
		await rm(folder, {
			recursive: true,
		});
	});

	describe('::saveModel', function () {
		it('should be there for the next studio', async function () {
			await studio.saveModel('author', author);
			await studio.saveModel('post', post);

			const other = new Studio(folder);
			await other.load();

			const res = await other.getState();

			expect(res.models).to.deep.equal([author, post]);
			expect(res.warnings).to.deep.equal([]);
			expect(res.graphql.error).to.equal(null);
		});

		it('should warn about a model that is not there yet', async function () {
			await studio.saveModel('author', author);

			const res = await studio.getState();

			expect(res.warnings.map(({model}) => model)).to.deep.equal([
				'author',
			]);
			expect(res.graphql.schema).to.equal(null);
		});

		it('should only save what works', async function () {
			await studio.saveModel('author', author);
			await studio.saveModel('post', post);
			await studio.createRecord('post', {
				id: 'p-1',
				info: {
					title: 'text',
				},
			});

			const res = [
				await getCode(() => studio.saveModel('other', author)),
				await getCode(() => studio.saveModel('post', null)),
				await getCode(() =>
					studio.saveModel(
						'post',
						Object.assign({}, post, {
							hooks: {
								id: 'nope',
							},
						}),
					),
				),
				// the record has text in there
				await getCode(() =>
					studio.saveModel(
						'post',
						Object.assign({}, post, {
							info: Object.assign({}, post.info, {
								title: {
									type: 'int',
								},
							}),
						}),
					),
				),
				// post has its truth
				await getCode(() => studio.removeModel('author')),
			];

			expect(res).to.deep.equal([
				'STUDIO_RENAME',
				'STUDIO_NOT_A_MODEL',
				'STUDIO_UNKNOWN_HOOK',
				'BM_MODELING_VALUE_TYPE',
				'BM_SCHEMA_UNKNOWN_TRUTH',
			]);
			expect((await studio.getState()).models).to.deep.equal([
				author,
				post,
			]);
		});

		it('should keep every model when saved at once', async function () {
			await Promise.all([
				studio.saveModel('author', author),
				studio.saveModel('post', post),
			]);

			const res = (await studio.getState()).models;

			expect(res.length).to.equal(2);
		});
	});

	describe('records', function () {
		beforeEach(async function () {
			await studio.saveModel('author', author);
			await studio.saveModel('post', post);
			await studio.createRecord('author', {
				id: 'a-1',
				name: 'Bob',
			});
			await studio.createRecord('post', {
				id: 'p-1',
				authorId: 'a-1',
				info: {
					title: 'one',
					views: 5,
				},
				tags: [
					{
						name: 'x',
					},
				],
			});
		});

		it('should empty what is left out of a replacement', async function () {
			await studio.replaceRecord(
				'post',
				{
					id: 'p-1',
				},
				{
					id: 'p-1',
					authorId: 'a-1',
					info: {
						title: 'two',
					},
				},
			);

			const res = await studio.getRecords('post');

			expect(res).to.deep.equal([
				{
					id: 'p-1',
					authorId: 'a-1',
					info: {
						title: 'two',
						views: null,
					},
					tags: [],
				},
			]);
		});

		it('should not take bad records', async function () {
			const ref = {
				id: 'a-1',
			};

			const res = [
				await getCode(() =>
					studio.createRecord('author', {
						id: 'a-1',
						name: 'Ann',
					}),
				),
				await getCode(() =>
					studio.createRecord('author', {
						id: 'a-2',
					}),
				),
				await getCode(() =>
					studio.createRecord('author', {
						name: 'Ann',
					}),
				),
				await getCode(() => studio.replaceRecord('author', ref, ref)),
				await getCode(() =>
					studio.replaceRecord('author', ref, {
						id: 'a-2',
						name: 'Ann',
					}),
				),
				await getCode(() => studio.removeRecord('author', {})),
				await getCode(() => studio.getRecords('nope')),
			];

			expect(res).to.deep.equal([
				'STUDIO_DUPLICATE',
				'BM_MODELING_VALIDATION',
				'STUDIO_NO_PRIMARY',
				'STUDIO_VALIDATION',
				'STUDIO_PRIMARY_CHANGED',
				'STUDIO_NO_PRIMARY',
				'STUDIO_UNKNOWN_MODEL',
			]);
			expect((await studio.getRecords('author')).length).to.equal(1);
		});

		it('should only remove the one', async function () {
			await studio.createRecord('author', {
				id: 'a-2',
				name: 'Ann',
			});
			await studio.removeRecord('author', {
				id: 'a-1',
			});

			const res = <{id: string}[]>await studio.getRecords('author');

			expect(res.map(({id}) => id)).to.deep.equal(['a-2']);
		});

		it('should be served by graphql', async function () {
			const res = await studio.runGraphql(
				'query ($id: String!) {author(id: $id) {name posts {id info {views}}}}',
				{
					id: 'a-1',
				},
			);

			expect(JSON.parse(JSON.stringify(res))).to.deep.equal({
				data: {
					author: {
						name: 'Bob',
						posts: [
							{
								id: 'p-1',
								info: {
									views: 5,
								},
							},
						],
					},
				},
			});
		});
	});

	describe('timestamps', function () {
		it('should be strings in the studio and their own type in the file', async function () {
			await studio.saveModel('visit', {
				reference: 'visit',
				info: {
					id: {
						type: 'string',
						primary: true,
					},
					at: {
						type: 'timestamp_s',
						primary: true,
					},
					seen: {
						type: 'timestamp_ms',
					},
					day: {
						type: 'datetime',
						primary: true,
					},
				},
				structure: {
					id: 'id',
					at: 'at',
					day: 'day',
					info: {
						seen: 'seen',
					},
				},
			});

			const ref = {
				id: 'a',
				at: '2024-01-02T00:00:00.000Z',
				day: '2024-01-04T00:00:00.000Z',
			};
			await studio.createRecord('visit', ref);
			await studio.replaceRecord(
				'visit',
				ref,
				Object.assign(
					{
						info: {
							seen: '2024-01-03',
						},
					},
					ref,
				),
			);

			const res = await studio.getRecords('visit');
			const content = await readFile(
				join(folder, 'records', 'visit.json'),
				'utf8',
			);

			expect(res).to.deep.equal([
				{
					id: 'a',
					at: '2024-01-02T00:00:00.000Z',
					day: '2024-01-04T00:00:00.000Z',
					info: {
						seen: '2024-01-03T00:00:00.000Z',
					},
				},
			]);
			expect(JSON.parse(content)).to.deep.equal([
				{
					id: 'a',
					at: 1704153600,
					day: '2024-01-04T00:00:00.000Z',
					info: {
						seen: 1704240000000,
					},
				},
			]);
			expect((await studio.removeRecord('visit', ref)).length).to.equal(1);
		});
	});

	describe('graphs', function () {
		const graph = {
			intervals: [
				{
					ref: '1',
					label: 'Week 1',
					order: 1,
				},
			],
			sections: {
				'1': {
					root: {
						ref: '__root__',
						type: 'root',
					},
					nodes: [
						{
							ref: 'kc',
							type: 'team',
						},
					],
					events: [],
				},
			},
		};

		it('should come back the same', async function () {
			await studio.saveGraph('season', graph);

			const res = await studio.getGraph('season');

			expect(res).to.deep.equal({
				reference: 'season',
				graph,
			});
		});

		it('should not take something else', async function () {
			const res = [
				await getCode(() => studio.saveGraph('season', null)),
				await getCode(() =>
					studio.saveGraph('season', {
						intervals: graph.intervals,
						sections: {},
					}),
				),
				await getCode(() => studio.getGraph('season')),
			];

			expect(res).to.deep.equal([
				'STUDIO_NOT_A_GRAPH',
				'STUDIO_GRAPH',
				'STUDIO_UNKNOWN_GRAPH',
			]);
		});
	});

	describe('http', function () {
		let server: Server;
		let port: number;

		beforeEach(async function () {
			server = createServer(
				buildListener(studio, (req, res) => res.end('page')),
			);
			await new Promise<void>((resolve) =>
				server.listen(0, '127.0.0.1', resolve),
			);
			port = (<AddressInfo>server.address()).port;
		});

		afterEach(async function () {
			await new Promise((resolve) => server.close(resolve));
		});

		// fetch won't let me set the host
		function call(
			method: string,
			path: string,
			headers: Record<string, string>,
			body = '',
		): Promise<{status: number; body: string}> {
			return new Promise((resolve, reject) => {
				const req = request(
					{
						port,
						method,
						path,
						headers,
						host: '127.0.0.1',
						agent: false,
					},
					async (res) => {
						const chunks = [];
						for await (const chunk of res) {
							chunks.push(chunk);
						}

						resolve({
							status: res.statusCode,
							body: Buffer.concat(chunks).toString(),
						});
					},
				);

				req.on('error', reject);
				req.end(body);
			});
		}

		it('should save and return the state', async function () {
			const res = await call(
				'PUT',
				'/api/models/author',
				{
					'content-type': 'application/json',
				},
				JSON.stringify(author),
			);

			expect(res.status).to.equal(200);
			expect(JSON.parse(res.body).models).to.deep.equal([author]);

			const file = JSON.parse(
				await readFile(join(folder, 'definitions/model.json'), 'utf8'),
			);

			expect(file[0].definition).to.deep.equal(author);
		});

		it('should keep other websites out', async function () {
			const json = 'application/json';
			const body = JSON.stringify(author);
			const path = '/api/models/author';

			const res = [
				await call('GET', '/api/state', {
					host: 'evil.example',
				}),
				await call('GET', '/api/state', {
					origin: 'https://evil.example',
				}),
				await call('PUT', path, {'content-type': 'text/plain'}, body),
				await call(
					'PUT',
					path,
					{
						'content-type': json,
						origin: 'http://localhost:1',
					},
					body,
				),
			];

			expect(res.map(({status}) => status)).to.deep.equal([
				403, 403, 403, 403,
			]);
			expect((await studio.getState()).models).to.deep.equal([]);
		});

		it('should answer with what went wrong', async function () {
			const headers = {
				'content-type': 'application/json',
			};

			const res = [
				await call('PUT', '/api/models/author', headers, '{'),
				await call('GET', '/api/graphs/nope', headers),
				await call('GET', '/api/nope', headers),
			];

			expect(
				res.map(({status, body}) => [status, JSON.parse(body).code]),
			).to.deep.equal([
				[400, 'STUDIO_BODY_JSON'],
				[404, 'STUDIO_UNKNOWN_GRAPH'],
				[404, 'STUDIO_ROUTE'],
			]);
		});
	});
});
