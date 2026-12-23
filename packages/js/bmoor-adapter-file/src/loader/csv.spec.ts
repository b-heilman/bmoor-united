import {expect} from 'chai';

import type {ContextualError} from '@bmoor/error';

import {CsvLoader} from './csv.ts';

function encode(content: string): Uint8Array {
	return new TextEncoder().encode(content);
}

function decode(content: Uint8Array): string {
	return new TextDecoder().decode(content);
}

describe('@bmoor/adapter-file :: CsvLoader', function () {
	const loader = new CsvLoader();
	const fields = [
		{
			path: 'id',
			type: 'string',
		},
		{
			path: 'info.views',
			type: 'number',
		},
		{
			path: 'tags[].name',
			type: 'string',
		},
		{
			path: 'extra',
			type: 'json',
		},
	];

	describe('::parse', function () {
		it('should read text, and json for lists and structured values', async function () {
			const res = await loader.parse(
				encode(
					'id,info.views,tags[].name,extra\n007,10,"[""x"",""y""]","{""a"":1}"\n',
				),
				fields,
			);

			expect(res.rows).to.deep.equal([
				{
					id: '007',
					'info.views': '10',
					'tags[].name': ['x', 'y'],
					extra: {
						a: 1,
					},
				},
			]);
		});

		it('should read quotes, windows line breaks, and blank lines', async function () {
			const res = await loader.parse(
				encode('\ufeffid,name\r\na,"one, ""two""\r\nthree"\r\n\r\nb,four'),
				fields,
			);

			expect(res.rows).to.deep.equal([
				{
					id: 'a',
					name: 'one, "two"\r\nthree',
				},
				{
					id: 'b',
					name: 'four',
				},
			]);
		});

		it('should tell empty text from a missing value', async function () {
			const res = await loader.parse(
				encode('id,name\na,\nb,""\n'),
				fields,
			);

			expect(res.rows).to.deep.equal([
				{
					id: 'a',
				},
				{
					id: 'b',
					name: '',
				},
			]);
		});

		it('should return nothing for an empty file', async function () {
			const res = await loader.parse(encode(''), fields);

			expect(res.rows).to.deep.equal([]);
		});

		it('should fail on content it can not use', async function () {
			const res = [];
			const contents = [
				'a,b\n1,2,3\n',
				'a,a\n1,2\n',
				'a\n"1\n',
				'extra\nnot json\n',
			];

			for (const content of contents) {
				try {
					await loader.parse(encode(content), fields);
				} catch (ex) {
					res.push((<ContextualError>ex).contexts[0].code);
				}
			}

			expect(res).to.deep.equal([
				'BM_ADAPTER_FILE_CSV_CELLS',
				'BM_ADAPTER_FILE_CSV_COLUMNS',
				'BM_ADAPTER_FILE_CSV_QUOTE',
				'BM_ADAPTER_FILE_CSV_JSON',
			]);
		});
	});

	describe('::serialize', function () {
		it('should write a column for every field', async function () {
			const res = await loader.serialize(
				{
					rows: [
						{
							id: 'one, "two"',
							info: {
								views: 5,
							},
							tags: [
								{
									name: 'x',
								},
							],
							extra: 'text',
						},
						{
							id: '',
							info: {
								views: null,
							},
						},
					],
				},
				fields,
			);

			expect(decode(res)).to.equal(
				'id,info.views,tags[].name,extra\n' +
					'"one, ""two""",5,"[""x""]","""text"""\n' +
					'"",,,\n',
			);
		});

		it('should keep columns the model does not have', async function () {
			const table = await loader.parse(
				encode('First Name,id,%\nBob,a,5\n'),
				[fields[0]],
			);

			const res = await loader.serialize(table, [fields[0]]);

			expect(decode(res)).to.equal('First Name,id,%\nBob,a,5\n');
		});
	});
});
