import path from "node:path";

export const APP_VERSION = "0.1.0";

let cachedDataDir: string | null = null;

export function getDataDir(): string {
	if (cachedDataDir) return cachedDataDir;
	const configured = process.env.SMB2GO_DATA_DIR;
	cachedDataDir = path.resolve(configured || path.join(process.cwd(), "data"));
	return cachedDataDir;
}

export function isDemoEnabled(): boolean {
	return process.env.SMB2GO_DEMO !== "0";
}

export function getPublicUrl(): string | null {
	const value = process.env.SMB2GO_PUBLIC_URL?.trim();
	return value ? value.replace(/\/+$/, "") : null;
}

export function getQuicProxy(): string | null {
	const value = process.env.SMB2GO_QUIC_PROXY?.trim();
	return value || null;
}

export function isProduction(): boolean {
	return process.env.NODE_ENV === "production";
}
