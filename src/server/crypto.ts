import {
	createCipheriv,
	createDecipheriv,
	createHash,
	randomBytes,
	randomUUID,
	scrypt,
	scryptSync,
	timingSafeEqual,
} from "node:crypto";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";
import { getDataDir } from "./config";

const SCRYPT_N = 65_536;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const SCRYPT_MAXMEM = 256 * 1024 * 1024;
const HASH_CONCURRENCY = 2;
let activeHashes = 0;
const hashWaiters: (() => void)[] = [];

let cachedMasterKey: Buffer | null = null;

function deriveKey(secret: string): Buffer {
	return scryptSync(secret.normalize("NFKC"), "smb2go.master.v1", 32, {
		N: SCRYPT_N,
		r: SCRYPT_R,
		p: SCRYPT_P,
		maxmem: 128 * 1024 * 1024,
	});
}

function masterKey(): Buffer {
	if (cachedMasterKey) return cachedMasterKey;
	const fromEnv = process.env.SMB2GO_SECRET?.trim();
	if (fromEnv) {
		if (fromEnv.length < 8) {
			throw new Error("SMB2GO_SECRET must be at least 8 characters long.");
		}
		cachedMasterKey = deriveKey(fromEnv);
		return cachedMasterKey;
	}

	const dataDir = getDataDir();
	mkdirSync(dataDir, { recursive: true });
	const keyFile = path.join(dataDir, "secret.key");
	if (existsSync(keyFile)) {
		const stored = readFileSync(keyFile, "utf8").trim();
		if (!stored) throw new Error(`Secret file at ${keyFile} is empty.`);
		cachedMasterKey = deriveKey(stored);
		return cachedMasterKey;
	}

	const generated = randomBytes(32).toString("base64url");
	writeFileSync(keyFile, `${generated}\n`, { mode: 0o600 });
	try {
		chmodSync(keyFile, 0o600);
	} catch {
		// Best effort on filesystems that do not support POSIX modes.
	}
	cachedMasterKey = deriveKey(generated);
	return cachedMasterKey;
}

function deriveAsync(
	password: string,
	salt: Buffer,
	keyLength: number,
	n: number,
	r: number,
	p: number,
): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		scrypt(
			password.normalize("NFKC"),
			salt,
			keyLength,
			{ N: n, r, p, maxmem: SCRYPT_MAXMEM },
			(error, derived) => {
				if (error) reject(error);
				else resolve(derived);
			},
		);
	});
}

async function withHashSlot<T>(operation: () => Promise<T>): Promise<T> {
	if (activeHashes >= HASH_CONCURRENCY) {
		await new Promise<void>((resolve) => hashWaiters.push(resolve));
	}
	activeHashes += 1;
	try {
		return await operation();
	} finally {
		activeHashes -= 1;
		hashWaiters.shift()?.();
	}
}

export async function hashPassword(password: string): Promise<string> {
	const salt = randomBytes(16);
	const derived = await withHashSlot(() =>
		deriveAsync(password, salt, KEY_LENGTH, SCRYPT_N, SCRYPT_R, SCRYPT_P),
	);
	return [
		"scrypt",
		SCRYPT_N,
		SCRYPT_R,
		SCRYPT_P,
		salt.toString("base64url"),
		derived.toString("base64url"),
	].join("$");
}

export function passwordNeedsUpgrade(stored: string): boolean {
	const [scheme, n] = stored.split("$");
	return scheme !== "scrypt" || Number(n) < SCRYPT_N;
}

export async function verifyPassword(
	password: string,
	stored: string,
): Promise<boolean> {
	try {
		const [scheme, nRaw, rRaw, pRaw, saltB64, hashB64] = stored.split("$");
		if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
		const n = Number(nRaw);
		const r = Number(rRaw);
		const p = Number(pRaw);
		if (!Number.isInteger(n) || n < 1_024 || n > 1_048_576) return false;
		if (!Number.isInteger(r) || r < 1 || r > 32) return false;
		if (!Number.isInteger(p) || p < 1 || p > 16) return false;
		const salt = Buffer.from(saltB64, "base64url");
		const expected = Buffer.from(hashB64, "base64url");
		const derived = await withHashSlot(() =>
			deriveAsync(password, salt, expected.length, n, r, p),
		);
		return (
			derived.length === expected.length && timingSafeEqual(derived, expected)
		);
	} catch {
		return false;
	}
}

export function encryptSecret(plaintext: string): string {
	const iv = randomBytes(12);
	const cipher = createCipheriv("aes-256-gcm", masterKey(), iv);
	const ciphertext = Buffer.concat([
		cipher.update(plaintext, "utf8"),
		cipher.final(),
	]);
	const tag = cipher.getAuthTag();
	return [
		"v1",
		iv.toString("base64url"),
		tag.toString("base64url"),
		ciphertext.toString("base64url"),
	].join(".");
}

export function decryptSecret(payload: string): string {
	const [version, ivB64, tagB64, cipherB64] = payload.split(".");
	if (version !== "v1" || !ivB64 || !tagB64 || !cipherB64) {
		throw new Error("Stored credentials are in an unknown format.");
	}
	try {
		const decipher = createDecipheriv(
			"aes-256-gcm",
			masterKey(),
			Buffer.from(ivB64, "base64url"),
		);
		decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
		return Buffer.concat([
			decipher.update(Buffer.from(cipherB64, "base64url")),
			decipher.final(),
		]).toString("utf8");
	} catch {
		throw new Error(
			"Stored credentials could not be decrypted. Check that SMB2GO_SECRET has not changed.",
		);
	}
}

export function hashToken(token: string): string {
	return createHash("sha256").update(token).digest("hex");
}

export function randomToken(bytes = 32): string {
	return randomBytes(bytes).toString("base64url");
}

export function randomId(): string {
	return randomUUID();
}

export function safeEqual(a: string, b: string): boolean {
	const bufA = Buffer.from(a);
	const bufB = Buffer.from(b);
	if (bufA.length !== bufB.length) return false;
	return timingSafeEqual(bufA, bufB);
}
