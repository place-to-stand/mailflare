/**
 * Starts a read and returns a check to use after decoding the response.
 * A newer read or a mutation can supersede it.
 */
export function createDriveReadTracker() {
	let revision = 0;
	return {
		start() {
			const started = ++revision;
			return () => revision === started;
		},
		invalidate() {
			revision++;
		},
	};
}
