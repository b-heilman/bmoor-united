# @bmoor/adapter-s3

`@bmoor/adapter-file`, with the files in an s3 bucket. This package only gets and puts the
objects, everything about json, csv and parquet is in that one.

## Usage

Pass the `S3` client from `@aws-sdk/client-s3` (not `S3Client`, it needs the `getObject` and
`putObject` methods):

```ts
import {S3} from '@aws-sdk/client-s3';
import {S3Adapter} from '@bmoor/adapter-s3';

// writes data/author.parquet
const adapter = new S3Adapter({
	client: new S3({}),
	bucket: 'my-bucket',
	prefix: 'data/',
	extension: 'parquet',
});
```

`extension`, `files`, `loaders`, `retries` and `install` are the same as in `FileAdapter`. The
bucket has to be there already.

It needs `s3:GetObject`, `s3:PutObject` and `s3:ListBucket`. Without the last one s3 answers
a missing file with access denied, so the first write can't create it.

Writes only go through if the object is still the one that was read (`If-Match` with its
ETag), so two processes can't undo each other. The one that loses tries again.
