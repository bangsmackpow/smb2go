import type { AuthState, CurrentUser } from "#/lib/types";
import { logActivity } from "./activity";
import { APP_VERSION, isDemoEnabled } from "./config";
import {
	hashPassword,
	passwordNeedsUpgrade,
	randomId,
	verifyPassword,
} from "./crypto";
import { getDb, nowIso, type UserRow } from "./db";
import { ensureDemoContent } from "./demo";
import {
	clearRateLimit,
	describeRetry,
	inspectRateLimit,
	registerRateLimitFailure,
} from "./rate-limit";
import { clientIp } from "./request";
import {
	createSession,
	deleteOtherSessions,
	destroySession,
	getSessionUser,
	toCurrentUser,
} from "./sessions";
import { clearSetupToken, verifySetupToken } from "./setup-token";
import { getTransportInfo } from "./transport";
import { createLoginChallenge } from "./two-factor";

const LOGIN_WINDOW_SECONDS = 15 * 60;
let dummyHashPromise: Promise<string> | null = null;

function dummyHash(): Promise<string> {
	if (!dummyHashPromise) {
		dummyHashPromise = hashPassword(randomId());
	}
	return dummyHashPromise;
}

function loginKeys(email: string) {
	const ip = clientIp() ?? "unknown";
	return {
		pair: `login:pair:${ip}:${email.toLowerCase()}`,
		ip: `login:ip:${ip}`,
		email: `login:email:${email.toLowerCase()}`,
	};
}

function assertNotThrottled(email: string) {
	const keys = loginKeys(email);
	const checks: [string, number][] = [
		[keys.pair, 8],
		[keys.ip, 30],
		[keys.email, 40],
	];
	for (const [key, limit] of checks) {
		const state = inspectRateLimit(key, limit);
		if (!state.allowed) {
			throw new Error(
				`Too many sign-in attempts. Try again in ${describeRetry(state.retryAfterSeconds)}.`,
			);
		}
	}
}

function recordFailure(email: string) {
	const keys = loginKeys(email);
	for (const key of [keys.pair, keys.ip, keys.email]) {
		registerRateLimitFailure(key, LOGIN_WINDOW_SECONDS);
	}
}

function clearFailures(email: string) {
	const keys = loginKeys(email);
	clearRateLimit(keys.pair);
	clearRateLimit(keys.email);
}

export function countUsers(): number {
	const row = getDb().prepare("SELECT COUNT(*) AS count FROM users").get() as
		| { count: number }
		| undefined;
	return Number(row?.count ?? 0);
}

export function needsSetup(): boolean {
	return countUsers() === 0;
}

export function getUserByEmail(email: string): UserRow | null {
	const row = getDb()
		.prepare("SELECT * FROM users WHERE email = ? COLLATE NOCASE LIMIT 1")
		.get(email.trim()) as unknown as UserRow | undefined;
	return row ?? null;
}

export function getUserById(id: string): UserRow | null {
	const row = getDb()
		.prepare("SELECT * FROM users WHERE id = ? LIMIT 1")
		.get(id) as unknown as UserRow | undefined;
	return row ?? null;
}

export async function setupAdmin(input: {
	email: string;
	password: string;
	name: string;
	setupToken: string;
}): Promise<CurrentUser> {
	if (!needsSetup()) {
		throw new Error("Setup has already been completed. Sign in instead.");
	}
	verifySetupToken(input.setupToken);

	const email = input.email.trim().toLowerCase();
	const name = input.name.trim() || email.split("@")[0];
	const password = input.password;
	if (password.length < 12) {
		throw new Error("Use a password with at least 12 characters.");
	}
	const passwordHash = await hashPassword(password);

	const user: UserRow = {
		id: randomId(),
		email,
		name,
		password_hash: passwordHash,
		role: "admin",
		created_at: nowIso(),
		last_login_at: nowIso(),
		totp_secret_enc: null,
		totp_enabled: 0,
		totp_recovery_codes: null,
		totp_last_step: null,
	};

	const db = getDb();
	db.exec("BEGIN IMMEDIATE");
	try {
		const count = db.prepare("SELECT COUNT(*) AS count FROM users").get() as
			| { count: number }
			| undefined;
		if (Number(count?.count ?? 0) > 0) {
			throw new Error("Setup has already been completed. Sign in instead.");
		}
		db.prepare(
			`INSERT INTO users (id, email, name, password_hash, role, created_at, last_login_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
		).run(
			user.id,
			user.email,
			user.name,
			user.password_hash,
			user.role,
			user.created_at,
			user.last_login_at,
		);
		db.exec("COMMIT");
	} catch (error) {
		try {
			db.exec("ROLLBACK");
		} catch {
			// The transaction may already be closed.
		}
		throw error;
	}

	clearSetupToken();
	createSession(user.id, { ip: clientIp() });
	logActivity({
		userId: user.id,
		action: "setup",
		detail: "Created the first administrator account",
	});
	await ensureDemoContent().catch(() => undefined);
	return toCurrentUser(user);
}

export type SignInResult =
	| { status: "ok"; user: CurrentUser }
	| { status: "totp"; challengeToken: string };

export async function signIn(
	emailInput: string,
	password: string,
): Promise<SignInResult> {
	const email = emailInput.trim().toLowerCase();
	assertNotThrottled(email);
	const user = getUserByEmail(email);
	const passwordValid = await verifyPassword(
		password,
		user?.password_hash ?? (await dummyHash()),
	);
	if (!user || !passwordValid) {
		recordFailure(email);
		throw new Error("Email or password is incorrect.");
	}
	clearFailures(email);
	let passwordHash = user.password_hash;
	if (passwordNeedsUpgrade(passwordHash)) {
		passwordHash = await hashPassword(password);
		getDb()
			.prepare("UPDATE users SET password_hash = ? WHERE id = ?")
			.run(passwordHash, user.id);
	}

	if (user.totp_enabled === 1) {
		await ensureDemoContent().catch(() => undefined);
		return {
			status: "totp",
			challengeToken: createLoginChallenge(user.id),
		};
	}

	getDb()
		.prepare("UPDATE users SET last_login_at = ? WHERE id = ?")
		.run(nowIso(), user.id);
	createSession(user.id, { ip: clientIp() });
	logActivity({ userId: user.id, action: "sign_in", detail: "Signed in" });
	await ensureDemoContent().catch(() => undefined);
	return {
		status: "ok",
		user: toCurrentUser({ ...user, password_hash: passwordHash }),
	};
}

export function signOut(): void {
	const user = getSessionUser();
	if (user) {
		logActivity({ userId: user.id, action: "sign_out", detail: "Signed out" });
	}
	destroySession();
}

export function updateAccount(
	userId: string,
	input: { name: string; email: string },
): CurrentUser {
	const db = getDb();
	const existing = getUserById(userId);
	if (!existing) throw new Error("Account not found.");
	const email = input.email.trim().toLowerCase();
	const name = input.name.trim();
	if (!email) throw new Error("Enter an email address.");
	if (!name) throw new Error("Enter a name.");
	const conflict = db
		.prepare("SELECT id FROM users WHERE email = ? COLLATE NOCASE AND id != ?")
		.get(email, userId) as { id: string } | undefined;
	if (conflict)
		throw new Error("Another account already uses that email address.");
	db.prepare("UPDATE users SET email = ?, name = ? WHERE id = ?").run(
		email,
		name,
		userId,
	);
	logActivity({
		userId,
		action: "settings.update",
		detail: "Updated account details",
	});
	return toCurrentUser({ ...existing, email, name });
}

export async function changePassword(
	userId: string,
	currentPassword: string,
	newPassword: string,
): Promise<number> {
	const user = getUserById(userId);
	if (!user) throw new Error("Account not found.");
	if (!(await verifyPassword(currentPassword, user.password_hash))) {
		throw new Error("Your current password is incorrect.");
	}
	if (newPassword.length < 12) {
		throw new Error("Use a password with at least 12 characters.");
	}
	if (newPassword === currentPassword) {
		throw new Error("Choose a password different from the current one.");
	}
	const newHash = await hashPassword(newPassword);
	getDb()
		.prepare("UPDATE users SET password_hash = ? WHERE id = ?")
		.run(newHash, userId);
	const revoked = deleteOtherSessions(userId);
	logActivity({
		userId,
		action: "settings.update",
		detail: `Changed password and revoked ${revoked} other ${revoked === 1 ? "session" : "sessions"}`,
	});
	return revoked;
}

export function revokeOtherSessions(userId: string): number {
	const count = deleteOtherSessions(userId);
	logActivity({
		userId,
		action: "settings.update",
		detail: `Revoked ${count} other ${count === 1 ? "session" : "sessions"}`,
	});
	return count;
}

export async function getAuthState(): Promise<AuthState> {
	await ensureDemoContent().catch(() => undefined);
	return {
		user: getSessionUser(),
		needsSetup: needsSetup(),
		transport: getTransportInfo(),
		demoEnabled: isDemoEnabled(),
		version: APP_VERSION,
	};
}
