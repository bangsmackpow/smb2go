import type { TransportInfo } from "#/lib/types";
import { getPublicUrl, getQuicProxy } from "./config";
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

	return {
		secure,
		protocol,
		httpVersion: forwardedVersion ?? (secure ? "h2 / h1.1" : "h1.1"),
		h2: forwardedVersion === "2" || forwardedVersion === "3",
		quicReady: true,
		quicProxy: getQuicProxy(),
		publicUrl: getPublicUrl(),
		host: requestHost(),
	};
}
