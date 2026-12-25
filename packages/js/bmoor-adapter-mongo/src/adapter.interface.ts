import type {MongoFilter} from './query.interface.ts';

export type MongoDocument = Record<string, unknown>;

// the parts I need of a collection from the mongodb driver, so it isn't a dependency
export interface MongoCollectionInterface {
	find(
		filter: MongoFilter,
		options?: {
			projection?: Record<string, 0 | 1>;
			sort?: [string, 1 | -1][];
			skip?: number;
			limit?: number;
		},
	): {toArray(): Promise<MongoDocument[]>};
	createIndex(
		keys: Record<string, 1>,
		options: {unique: boolean},
	): Promise<unknown>;
	insertMany(docs: MongoDocument[]): Promise<unknown>;
	updateMany(
		filter: MongoFilter,
		update: {$set: Record<string, unknown>},
	): Promise<unknown>;
	deleteMany(filter: MongoFilter): Promise<{deletedCount: number}>;
}

export interface MongoDbInterface {
	collection(name: string): MongoCollectionInterface;
}

export interface MongoAdapterSettings {
	db: MongoDbInterface;
	collections?: Record<string, string>; // model reference => collection
}
