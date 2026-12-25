import {expect} from 'chai';
import {parquetMetadata} from 'hyparquet';
import {parquetWriteBuffer} from 'hyparquet-writer';
import {gunzipSync, gzipSync} from 'node:zlib';

import {fitRow} from '@bmoor/modeling';

import {ParquetLoader} from './parquet.ts';

describe('@bmoor/adapter-file :: ParquetLoader', function () {
	const loader = new ParquetLoader();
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
			path: 'createdAt',
			type: 'timestamp_ms',
		},
		{
			path: 'madeAt',
			type: 'datetime',
		},
		{
			path: 'dates',
			type: 'datetime',
			isMany: true,
		},
		{
			path: 'isLive',
			type: 'boolean',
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

	function getSchema(content: Uint8Array): string[] {
		return parquetMetadata(content).schema.map(
			(element) =>
				`${element.name}: ${element.converted_type || element.type}`,
		);
	}

	describe('::serialize', function () {
		it('should give every field its own type', async function () {
			const res = await loader.serialize(
				{
					rows: [
						{
							id: '007',
						},
					],
				},
				fields,
			);

			expect(getSchema(res).slice(1)).to.deep.equal([
				'id: UTF8',
				'info.views: DOUBLE',
				'createdAt: INT64',
				'madeAt: TIMESTAMP_MILLIS',
				'dates: JSON',
				'isLive: BOOLEAN',
				'tags[].name: JSON',
				'extra: JSON',
			]);
		});

		it('should read back the same rows', async function () {
			const rows = [
				{
					id: '007',
					info: {
						views: 1.5,
					},
					createdAt: 1797650677342,
					madeAt: new Date(1797650677342),
					dates: [new Date(0)],
					isLive: false,
					tags: [
						{
							name: 'x',
						},
						{
							name: 'y',
						},
					],
					extra: {
						a: [1],
					},
				},
				{
					id: '',
					tags: [],
					extra: 'text',
				},
				{
					id: 'c',
				},
			];

			const content = await loader.serialize(
				{
					rows,
				},
				fields,
			);
			const res = await loader.parse(content);

			expect(res.rows.map((row) => fitRow(row, fields))).to.deep.equal(
				rows,
			);
		});

		it('should use a custom compression', async function () {
			const gzip = new ParquetLoader({
				codec: 'GZIP',
				compressors: {
					GZIP: (input) => gzipSync(input),
				},
				decompressors: {
					GZIP: (input) => gunzipSync(input),
				},
			});
			const rows = [
				{
					id: 'a',
				},
				{
					id: 'b',
				},
			];

			const content = await gzip.serialize(
				{
					rows,
				},
				[fields[0]],
			);
			const res = await gzip.parse(content);

			expect(res.rows).to.deep.equal(rows);
			expect(
				parquetMetadata(content).row_groups[0].columns[0].meta_data.codec,
			).to.equal('GZIP');
		});

		it('should fail without a way to compress', async function () {
			let failed = false;
			try {
				await new ParquetLoader({
					codec: 'ZSTD',
				}).serialize(
					{
						rows: [],
					},
					fields,
				);
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});

		it('should write a file without rows', async function () {
			const content = await loader.serialize(
				{
					rows: [],
				},
				fields,
			);
			const res = await loader.parse(content);

			expect(res.rows).to.deep.equal([]);
		});

		it('should keep nested columns and ones the model does not have', async function () {
			const original = new Uint8Array(
				parquetWriteBuffer({
					schema: [
						{
							name: 'root',
							num_children: 3,
						},
						{
							name: 'day',
							type: 'INT32',
							converted_type: 'DATE',
							repetition_type: 'OPTIONAL',
						},
						{
							name: 'info',
							num_children: 3,
							repetition_type: 'OPTIONAL',
						},
						{
							name: 'views',
							type: 'INT64',
							repetition_type: 'OPTIONAL',
						},
						{
							name: 'seen',
							type: 'INT64',
							converted_type: 'TIMESTAMP_MILLIS',
							repetition_type: 'OPTIONAL',
						},
						{
							name: 'read',
							type: 'INT64',
							converted_type: 'TIMESTAMP_MILLIS',
							repetition_type: 'OPTIONAL',
						},
						{
							name: 'id',
							type: 'BYTE_ARRAY',
							converted_type: 'UTF8',
							repetition_type: 'OPTIONAL',
						},
					],
					columnData: [
						{
							name: 'day',
							data: [new Date('2024-01-02')],
						},
						{
							name: 'info',
							data: [
								{
									views: 5n,
									seen: new Date(1000),
									read: new Date(5000),
								},
							],
						},
						{
							name: 'id',
							data: ['a'],
						},
					],
				}),
			);
			const known = [
				fields[0],
				fields[1],
				{
					path: 'info.seen',
					type: 'timestamp_ms',
				},
				{
					path: 'info.read',
					type: 'timestamp_s',
				},
				{
					path: 'info.other',
					type: 'string',
				},
			];

			const table = await loader.parse(original);
			table.rows = table.rows.map((row) => fitRow(row, known));

			expect(table.rows).to.deep.equal([
				{
					day: new Date('2024-01-02'),
					info: {
						views: 5,
						seen: 1000,
						read: 5,
					},
					id: 'a',
				},
			]);

			table.rows[0]['info'].other = 'new';

			const content = await loader.serialize(table, known);
			const res = await loader.parse(content);

			expect(res.rows.map((row) => fitRow(row, known))).to.deep.equal(
				table.rows,
			);
			expect(getSchema(content).slice(1)).to.deep.equal(
				getSchema(original).slice(1).concat('info.other: UTF8'),
			);
		});
	});
});
