import type {StoreFile, StoreInterface} from '@bmoor/adapter-file';

import type {
	S3ClientInterface,
	S3StoreSettings,
} from './store.interface.ts';

export class S3Store implements StoreInterface {
	client: S3ClientInterface;
	bucket: string;
	prefix: string;

	constructor(settings: S3StoreSettings) {
		this.client = settings.client;
		this.bucket = settings.bucket;
		this.prefix = settings.prefix || '';
	}

	async read(path: string): Promise<StoreFile> {
		try {
			const res = await this.client.getObject({
				Bucket: this.bucket,
				Key: this.prefix + path,
			});

			return {
				content: await res.Body.transformToByteArray(),
				version: res.ETag,
			};
		} catch (ex) {
			// by name, a missing bucket is a 404 too and shouldn't look like an empty one
			if ((<Error>ex).name === 'NoSuchKey') {
				return null;
			} else {
				throw ex;
			}
		}
	}

	async write(
		path: string,
		content: Uint8Array,
		version: string,
	): Promise<boolean> {
		const condition: {IfMatch?: string; IfNoneMatch?: string} = {};
		// 412 is a failed condition, 409 is two writes at the same moment
		const conflicts = [409, 412];

		if (version) {
			condition.IfMatch = version;
			// the file was deleted since I read it
			conflicts.push(404);
		} else {
			condition.IfNoneMatch = '*';
		}

		try {
			await this.client.putObject(
				Object.assign(
					{
						Bucket: this.bucket,
						Key: this.prefix + path,
						Body: content,
					},
					condition,
				),
			);

			return true;
		} catch (ex) {
			const metadata = (<{$metadata?: {httpStatusCode: number}}>ex)
				.$metadata;

			if (metadata && conflicts.includes(metadata.httpStatusCode)) {
				return false;
			} else {
				throw ex;
			}
		}
	}
}
