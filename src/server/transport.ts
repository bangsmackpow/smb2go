import type { TransportInfo } from "#/lib/types";
import { getPublicUrl, getQuicProxy, trustProxy } from "./config";
import {
	currentRequest,
	isSecureRequest,
	requestHost,
	requestProtocol,
} from "./request";

export function getTransportInfo(): TransportInfo {
	const secure = isSecureRequest();
	const protocol = requestProtocol();
	const forwardedVersion =
		currentRequest()?.headers.get("x-forwarded-http-version") ?? null;
	const httpVersion = forwardedVersion
		? forwardedVersion === "2"
			? "HTTP/2"
			: forwardedVersion === "3"
				? "HTTP/3"
				: `HTTP/${forwardedVersion}`
		: secure
			? "h2 / h1.1"
			: "h1.1";

	return {
		secure,
		protocol,
		httpVersion,
		h2: forwardedVersion === "2" || forwardedVersion === "3",
		quicReady: true,
		quicProxy: getQuicProxy(),
		publicUrl: getPublicUrl(),
		host: requestHost(),
		trustProxy: trustProxy(),
	};
}
