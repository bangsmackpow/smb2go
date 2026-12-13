export function fileRawUrl(
	connectionId: string,
	path: string,
	options?: { download?: boolean },
): string {
	const params = new URLSearchParams({ connection: connectionId, path });
	if (options?.download) params.set("download", "1");
	return `/api/files/raw?${params.toString()}`;
}

export function shareDownloadUrl(
	token: string,
	path: string,
	options?: { inline?: boolean },
): string {
	const params = new URLSearchParams();
	if (path) params.set("path", path);
	if (options?.inline) params.set("inline", "1");
	const query = params.toString();
	return `/api/shares/${encodeURIComponent(token)}/download${query ? `?${query}` : ""}`;
}

export function sharePageUrl(token: string): string {
	return `/s/${encodeURIComponent(token)}`;
}
