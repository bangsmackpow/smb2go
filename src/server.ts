import handler, { createServerEntry } from "@tanstack/react-start/server-entry";
import { trustProxy } from "#/server/config";

/**
 * Adds defense-in-depth response headers without interfering with headers set
 * by individual routes (notably the sandbox CSP on file previews).
 */
export default createServerEntry({
	async fetch(request, opts) {
		const response = await handler.fetch(request, opts);
		const headers = new Headers(response.headers);
		const setIfMissing = (name: string, value: string) => {
			if (!headers.has(name)) headers.set(name, value);
		};

		setIfMissing("X-Content-Type-Options", "nosniff");
		setIfMissing("X-Frame-Options", "SAMEORIGIN");
		setIfMissing("Referrer-Policy", "strict-origin-when-cross-origin");
		setIfMissing(
			"Permissions-Policy",
			"camera=(), microphone=(), geolocation=()",
		);
		setIfMissing("X-Robots-Tag", "noindex, nofollow");

		const forwardedProto = trustProxy()
			? request.headers.get("x-forwarded-proto")
			: null;
		let isHttps = forwardedProto === "https";
		if (!isHttps) {
			try {
				isHttps = new URL(request.url).protocol === "https:";
			} catch {
				isHttps = false;
			}
		}
		if (isHttps) {
			setIfMissing(
				"Strict-Transport-Security",
				"max-age=15552000; includeSubDomains",
			);
		}

		return new Response(response.body, {
			status: response.status,
			statusText: response.statusText,
			headers,
		});
	},
});
