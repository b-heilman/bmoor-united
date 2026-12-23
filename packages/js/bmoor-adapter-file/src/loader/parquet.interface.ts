import type {
	CompressionCodec,
	Compressors as Decompressors,
} from 'hyparquet';
import type {parquetWriteBuffer} from 'hyparquet-writer';

// snappy and uncompressed work without any of this
export interface ParquetLoaderSettings {
	codec?: CompressionCodec; // what to write with, SNAPPY by default
	compressors?: Parameters<typeof parquetWriteBuffer>[0]['compressors']; // codec => compress, for writing
	decompressors?: Decompressors; // codec => decompress, for reading
}
