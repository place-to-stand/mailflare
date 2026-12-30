export type StorageStatus = {
	/** `backblaze`, `s3`, `r2`, `files`, `vercel-blob`, or the id of a storage connector plugin. */
	provider: string;
	configured: boolean;
	bucket: string | null;
	endpoint: string | null;
};
