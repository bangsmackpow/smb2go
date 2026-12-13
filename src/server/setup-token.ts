import {
	chmodSync,
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";
import { getDataDir } from "./config";
import { randomToken, safeEqual } from "./crypto";

const TOKEN_FILE = "setup.token";
let loggedThisProcess = false;

function tokenPath(): string {
	return path.join(getDataDir(), TOKEN_FILE);
}

function envToken(): string | null {
	return process.env.SMB2GO_SETUP_TOKEN?.trim() || null;
}

function readFileToken(): string | null {
	try {
		if (!existsSync(tokenPath())) return null;
		const value = readFileSync(tokenPath(), "utf8").trim();
		return value || null;
	} catch {
		return null;
	}
}

export function ensureSetupToken(): string {
	const fromEnv = envToken();
	if (fromEnv) return fromEnv;
	const existing = readFileToken();
	if (existing) return existing;

	const token = randomToken(18);
	mkdirSync(path.dirname(tokenPath()), { recursive: true });
	writeFileSync(tokenPath(), `${token}\n`, { mode: 0o600 });
	try {
		chmodSync(tokenPath(), 0o600);
	} catch {
		// Best effort on filesystems without POSIX modes.
	}
	return token;
}

export function verifySetupToken(input: string | null | undefined): void {
	const expected = envToken() ?? readFileToken();
	if (!expected) {
		throw new Error(
			"No setup token is available. Restart the container and check the logs.",
		);
	}
	if (expected.length < 16) {
		throw new Error(
			"SMB2GO_SETUP_TOKEN must be at least 16 characters. Remove it to use the generated token instead.",
		);
	}
	if (!input || !safeEqual(input.trim(), expected)) {
		throw new Error(
			"That setup token is not correct. Check the container logs for the current token.",
		);
	}
}

export function clearSetupToken(): void {
	try {
		rmSync(tokenPath(), { force: true });
	} catch {
		// Ignore cleanup failures; setup is already complete.
	}
}

/**
 * Log the first-run token until an account exists. Logging is intentionally
 * limited to once per process so request handling stays quiet.
 */
export function logSetupTokenIfNeeded(hasUsers: boolean): void {
	if (hasUsers) {
		clearSetupToken();
		return;
	}
	if (loggedThisProcess) return;
	loggedThisProcess = true;

	if (envToken()) {
		console.info(
			"[smb2go] First-run setup token is provided by SMB2GO_SETUP_TOKEN.",
		);
		return;
	}

	const token = ensureSetupToken();
	console.info("");
	console.info(`[smb2go] First-run setup token: ${token}`);
	console.info(
		`[smb2go] Open /setup and enter this token (stored at ${tokenPath()}).`,
	);
	console.info("");
}
