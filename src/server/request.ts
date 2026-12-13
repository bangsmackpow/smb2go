import { getRequest } from "@tanstack/react-start/server";

export function currentRequest(): Request | null {
	try {
		return getRequest() ?? null;
	} catch {
		return null;
	}
}

export function clientIp(): string | null {
	const request = currentRequest();
	if (!request) return null;
	const forwarded = request.headers.get("x-forwarded-for");
	if (forwarded) return forwarded.split(",")[0]?.trim() || null;
	return request.headers.get("x-real-ip");
}

export function requestProtocol(): string {
	const request = currentRequest();
	if (!request) return "http";
	const forwarded = request.headers.get("x-forwarded-proto");
	if (forwarded) return forwarded.split(",")[0]?.trim() || "http";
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
	return request.headers.get("x-forwarded-host") || request.headers.get("host");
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
	const host =
		request.headers.get("x-forwarded-host") || request.headers.get("host");
	if (!host) return;
	try {
		if (new URL(origin).host !== host) {
			throw new Error("Cross-origin requests are not allowed.");
		}
	} catch {
		throw new Error("Cross-origin requests are not allowed.");
	}
}
