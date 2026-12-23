// the parts I need of the S3 client from @aws-sdk/client-s3, so it isn't a dependency
export interface S3ClientInterface {
	getObject(input: {Bucket: string; Key: string}): Promise<{
		Body?: {transformToByteArray(): Promise<Uint8Array>};
		ETag?: string;
	}>;
	putObject(input: {
		Bucket: string;
		Key: string;
		Body: Uint8Array;
		IfMatch?: string;
		IfNoneMatch?: string;
	}): Promise<unknown>;
}

export interface S3StoreSettings {
	client: S3ClientInterface;
	bucket: string;
	prefix?: string; // put in front of the file name as is, 'data/' for a folder
}
