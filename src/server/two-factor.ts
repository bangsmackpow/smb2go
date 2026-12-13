import type { CurrentUser } from "#/lib/types";
import { logActivity } from "./activity";
import {
	decryptSecret,
	encryptSecret,
	hashToken,
	randomId,
	randomToken,
	safeEqual,
	verifyPassword,
} from "./crypto";
import { getDb, nowIso, type UserRow } from "./db";
import {
	clearRateLimit,
	describeRetry,
	inspectRateLimit,
	registerRateLimitFailure,
} from "./rate-limit";
import { clientIp } from "./request";
import { createSession, deleteOtherSessions, toCurrentUser } from "./sessions";
import {
	generateRecoveryCodes,
	generateTotpSecret,
	looksLikeTotpCode,
	normalizeRecoveryCode,
	totpUri,
	verifyTotpCode,
} from "./totp";

const CHALLENGE_TTL_SECONDS = 5 * 60;
const CHALLENGE_MAX_ATTEMPTS = 5;
const TOTP_WINDOW_SECONDS = 15 * 60;

interface ChallengeRow {
	id: string;
	user_id: string;
	token_hash: string;
	created_at: string;
	expires_at: string;
	attempts: number;
}

function challengeRateKey() {
	return `2fa:ip:${clientIp() ?? "unknown"}`;
}

function parseRecoveryHashes(user: UserRow): string[] {
	try {
		const parsed = JSON.parse(user.totp_recovery_codes ?? "[]");
		return Array.isArray(parsed)
			? parsed.filter((value): value is string => typeof value === "string")
			: [];
	} catch {
		return [];
	}
}

function storeRecoveryHashes(userId: string, hashes: string[]) {
	getDb()
		.prepare("UPDATE users SET totp_recovery_codes = ? WHERE id = ?")
		.run(JSON.stringify(hashes), userId);
}

function hashRecoveryCodes(codes: string[]): string[] {
	return codes.map((code) => hashToken(normalizeRecoveryCode(code)));
}

function consumeRecoveryCode(user: UserRow, input: string): boolean {
	const hashes = parseRecoveryHashes(user);
	const candidate = hashToken(normalizeRecoveryCode(input));
	let matchIndex = -1;
	for (let index = 0; index < hashes.length; index += 1) {
		if (safeEqual(candidate, hashes[index])) {
			matchIndex = index;
			break;
		}
	}
	if (matchIndex === -1) return false;
	hashes.splice(matchIndex, 1);
	storeRecoveryHashes(user.id, hashes);
	return true;
}

function verifyTotpForUser(
	user: UserRow,
	input: string,
): { valid: boolean; step: number | null } {
	if (!user.totp_secret_enc) return { valid: false, step: null };
	let secret: string;
	try {
		secret = decryptSecret(user.totp_secret_enc);
	} catch {
		return { valid: false, step: null };
	}
	const result = verifyTotpCode(secret, input);
	if (!result.valid || result.step === null) {
		return { valid: false, step: null };
	}
	if (user.totp_last_step !== null && result.step <= user.totp_last_step) {
		return { valid: false, step: null };
	}
	getDb()
		.prepare("UPDATE users SET totp_last_step = ? WHERE id = ?")
		.run(result.step, user.id);
	return { valid: true, step: result.step };
}

function verifySecondFactor(user: UserRow, input: string): boolean {
	const trimmed = input.trim();
	if (looksLikeTotpCode(trimmed)) {
		return verifyTotpForUser(user, trimmed).valid;
	}
	return consumeRecoveryCode(user, trimmed);
}

export function createLoginChallenge(userId: string): string {
	const db = getDb();
	const token = randomToken(32);
	const now = new Date();
	const expires = new Date(now.getTime() + CHALLENGE_TTL_SECONDS * 1000);
	db.prepare(
		"DELETE FROM login_challenges WHERE user_id = ? OR expires_at <= ?",
	).run(userId, nowIso());
	db.prepare(
		`INSERT INTO login_challenges
       (id, user_id, token_hash, created_at, expires_at, attempts)
     VALUES (?, ?, ?, ?, ?, 0)`,
	).run(
		randomId(),
		userId,
		hashToken(token),
		now.toISOString(),
		expires.toISOString(),
	);
	return token;
}

export async function verifyLoginChallenge(
	challengeToken: string,
	code: string,
): Promise<CurrentUser> {
	const db = getDb();
	const row = db
		.prepare("SELECT * FROM login_challenges WHERE token_hash = ? LIMIT 1")
		.get(hashToken(challengeToken)) as ChallengeRow | undefined;
	if (!row || Date.parse(row.expires_at) <= Date.now()) {
		throw new Error("That sign-in attempt expired. Enter your password again.");
	}
	if (row.attempts >= CHALLENGE_MAX_ATTEMPTS) {
		db.prepare("DELETE FROM login_challenges WHERE id = ?").run(row.id);
		throw new Error("Too many codes entered. Enter your password again.");
	}

	const ipLimit = inspectRateLimit(challengeRateKey(), 15);
	if (!ipLimit.allowed) {
		throw new Error(
			`Too many two-factor attempts. Try again in ${describeRetry(ipLimit.retryAfterSeconds)}.`,
		);
	}

	const user = db
		.prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
		.get(row.user_id) as unknown as UserRow | undefined;
	if (!user || user.totp_enabled !== 1) {
		db.prepare("DELETE FROM login_challenges WHERE id = ?").run(row.id);
		throw new Error("Two-factor authentication is not active. Sign in again.");
	}

	const valid = verifySecondFactor(user, code);
	if (!valid) {
		db.prepare(
			"UPDATE login_challenges SET attempts = attempts + 1 WHERE id = ?",
		).run(row.id);
		registerRateLimitFailure(challengeRateKey(), TOTP_WINDOW_SECONDS);
		throw new Error("That authentication code is not correct.");
	}

	db.prepare("DELETE FROM login_challenges WHERE id = ?").run(row.id);
	clearRateLimit(challengeRateKey());
	db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(
		nowIso(),
		user.id,
	);
	createSession(user.id, { ip: clientIp() });
	logActivity({
		userId: user.id,
		action: "sign_in",
		detail: "Signed in with two-factor authentication",
	});
	const refreshed = db
		.prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
		.get(user.id) as unknown as UserRow;
	return toCurrentUser(refreshed);
}

export async function startTotpSetup(userId: string): Promise<{
	secret: string;
	uri: string;
	recoveryCodes: string[];
}> {
	const db = getDb();
	const user = db
		.prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
		.get(userId) as unknown as UserRow | undefined;
	if (!user) throw new Error("Account not found.");
	if (user.totp_enabled === 1) {
		throw new Error("Two-factor authentication is already enabled.");
	}

	const secret = generateTotpSecret();
	const recoveryCodes = generateRecoveryCodes(10);
	db.prepare(
		`UPDATE users SET
       totp_secret_enc = ?, totp_enabled = 0, totp_recovery_codes = ?, totp_last_step = NULL
     WHERE id = ?`,
	).run(
		encryptSecret(secret),
		JSON.stringify(hashRecoveryCodes(recoveryCodes)),
		userId,
	);

	return {
		secret,
		uri: totpUri(user.email, secret),
		recoveryCodes,
	};
}

export async function confirmTotpSetup(
	userId: string,
	code: string,
): Promise<CurrentUser> {
	const db = getDb();
	const user = db
		.prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
		.get(userId) as unknown as UserRow | undefined;
	if (!user) throw new Error("Account not found.");
	if (user.totp_enabled === 1) {
		throw new Error("Two-factor authentication is already enabled.");
	}
	if (!user.totp_secret_enc) {
		throw new Error("Start the setup again to generate a secret.");
	}
	const result = verifyTotpForUser(user, code.trim());
	if (!result.valid) {
		throw new Error(
			"That authentication code is not correct. Check the clock on your device.",
		);
	}
	db.prepare("UPDATE users SET totp_enabled = 1 WHERE id = ?").run(userId);
	deleteOtherSessions(userId);
	logActivity({
		userId,
		action: "settings.update",
		detail: "Enabled two-factor authentication",
	});
	const refreshed = db
		.prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
		.get(userId) as unknown as UserRow;
	return toCurrentUser(refreshed);
}

async function verifyOwnership(
	user: UserRow,
	password: string,
	code: string,
): Promise<void> {
	if (!(await verifyPassword(password, user.password_hash))) {
		throw new Error("Your current password is incorrect.");
	}
	const valid = verifySecondFactor(user, code);
	if (!valid) {
		throw new Error("That authentication code is not correct.");
	}
}

export async function disableTotp(
	userId: string,
	password: string,
	code: string,
): Promise<CurrentUser> {
	const db = getDb();
	const user = db
		.prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
		.get(userId) as unknown as UserRow | undefined;
	if (!user) throw new Error("Account not found.");
	if (user.totp_enabled !== 1) {
		throw new Error("Two-factor authentication is not enabled.");
	}
	await verifyOwnership(user, password, code);
	db.prepare(
		`UPDATE users SET
       totp_secret_enc = NULL, totp_enabled = 0, totp_recovery_codes = NULL, totp_last_step = NULL
     WHERE id = ?`,
	).run(userId);
	deleteOtherSessions(userId);
	logActivity({
		userId,
		action: "settings.update",
		detail: "Disabled two-factor authentication",
	});
	const refreshed = db
		.prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
		.get(userId) as unknown as UserRow;
	return toCurrentUser(refreshed);
}

export async function regenerateRecoveryCodes(
	userId: string,
	password: string,
	code: string,
): Promise<string[]> {
	const db = getDb();
	const user = db
		.prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
		.get(userId) as unknown as UserRow | undefined;
	if (!user) throw new Error("Account not found.");
	if (user.totp_enabled !== 1) {
		throw new Error("Two-factor authentication is not enabled.");
	}
	await verifyOwnership(user, password, code);
	const codes = generateRecoveryCodes(10);
	storeRecoveryHashes(userId, hashRecoveryCodes(codes));
	logActivity({
		userId,
		action: "settings.update",
		detail: "Regenerated two-factor recovery codes",
	});
	return codes;
}
