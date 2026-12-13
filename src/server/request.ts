import { getRequest, getRequestIP } from "@tanstack/react-start/server";
import { trustProxy } from "./config";

export function currentRequest(): Request | null {
	try {
		return getRequest() ?? null;
	} catch {
		return null;
	}
}

export function clientIp(): string | null {
	try {
		if (trustProxy()) {
			const forwarded = currentRequest()?.headers.get("x-forwarded-for");
			if (forwarded) {
				const parts = forwarded
					.split(",")
					.map((part) => part.trim())
					.filter(Boolean);
				// With a single trusted proxy, the right-most entry is the one
				// appended by the proxy; earlier values are client-controlled.
				const nearest = parts.at(-1);
				if (nearest) return nearest;
			}
		}
		return getRequestIP({ xForwardedFor: false })?.trim() || null;
	} catch {
		return null;
	}
}

export function requestProtocol(): string {
	const request = currentRequest();
	if (!request) return "http";
	if (trustProxy()) {
		const forwarded = request.headers.get("x-forwarded-proto");
		if (forwarded) return forwarded.split(",")[0]?.trim() || "http";
	}
	try {
		return new URL(request.url).protocol.replace(":", "") || "http";
	} catch {
		return "http";
	}
}

export function isSecureRequest(): boolean {
	if (process.env.SMB2GO_SECURE_COOKIES === "1") return true;
	return requestProtocol() === "https";
}

export function requestHost(): string | null {
	const request = currentRequest();
	if (!request) return null;
	if (trustProxy()) {
		const forwarded = request.headers.get("x-forwarded-host");
		if (forwarded) return forwarded.split(",")[0]?.trim() || null;
	}
	return request.headers.get("host");
}

/**
 * Cheap CSRF defense for mutating endpoints. SameSite=Lax already blocks most
 * cross-site cookie writes; this also rejects mismatched browser origins.
 */
export function assertSameOrigin(): void {
	const request = currentRequest();
	if (!request) return;
	if (request.method === "GET" || request.method === "HEAD") return;
	const origin = request.headers.get("origin");
	if (!origin) return;
	const host = requestHost();
	if (!host) return;
	try {
		if (new URL(origin).host !== host) {
			throw new Error("Cross-origin requests are not allowed.");
		}
	} catch {
		throw new Error("Cross-origin requests are not allowed.");
	}
}
