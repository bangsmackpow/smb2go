import { useEffect, useState } from "react";

interface ObjectUrlState {
	url: string | null;
	loading: boolean;
	error: boolean;
}

/**
 * Fetch a file and expose it as a blob URL. The Nitro dev server treats image
 * media requests as static assets, so previews use a fetch instead of pointing
 * <img> straight at the API route.
 */
export function useObjectUrl(
	url: string | null,
	enabled = true,
): ObjectUrlState {
	const [state, setState] = useState<ObjectUrlState>({
		url: null,
		loading: Boolean(url && enabled),
		error: false,
	});

	useEffect(() => {
		if (!url || !enabled) {
			setState({ url: null, loading: false, error: false });
			return;
		}

		const controller = new AbortController();
		let objectUrl: string | null = null;
		setState({ url: null, loading: true, error: false });

		fetch(url, { signal: controller.signal })
			.then(async (response) => {
				if (!response.ok) throw new Error("Preview failed");
				return response.blob();
			})
			.then((blob) => {
				objectUrl = URL.createObjectURL(blob);
				setState({ url: objectUrl, loading: false, error: false });
			})
			.catch((error: unknown) => {
				if (error instanceof DOMException && error.name === "AbortError")
					return;
				setState({ url: null, loading: false, error: true });
			});

		return () => {
			controller.abort();
			if (objectUrl) URL.revokeObjectURL(objectUrl);
		};
	}, [url, enabled]);

	return state;
}
