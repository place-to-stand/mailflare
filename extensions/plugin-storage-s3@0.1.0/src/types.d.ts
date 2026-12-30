/** Connection to an S3-compatible bucket: Backblaze B2, AWS S3 or another service. The fields keep their B2 names. */
export type B2Config = {
	keyId: string;
	applicationKey: string;
	bucket: string;
	/** S3-compatible endpoint host without scheme, e.g. s3.us-west-004.backblazeb2.com. */
	endpoint: string;
	/** Signing region, e.g. us-west-004. */
	region: string;
	/** The bucket goes in the path (host/bucket/key), not in the host name. */
	pathStyle?: boolean;
	/** Path the service lives under, e.g. /storage/v1/s3. */
	basePath?: string;
	/** Plain http, only when the custom endpoint says so. */
	insecure?: boolean;
};

export type B2HttpMetadata = { contentType?: string; contentDisposition?: string; cacheControl?: string };
