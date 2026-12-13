import type { AuthState, CurrentUser } from "#/lib/types";
import { logActivity } from "./activity";
import { isDemoEnabled } from "./config";
import { hashPassword, randomId, verifyPassword } from "./crypto";
import { getDb, nowIso, type UserRow } from "./db";
import { ensureDemoContent } from "./demo";
import { clientIp } from "./request";
import {
	createSession,
	deleteOtherSessions,
	destroySession,
	getSessionUser,
	toCurrentUser,
} from "./sessions";
import { getTransportInfo } from "./transport";

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function rateLimitKey(email: string): string {
	return `${clientIp() ?? "local"}|${email.toLowerCase()}`;
}

function assertNotThrottled(email: string) {
	const key = rateLimitKey(email);
	const entry = loginAttempts.get(key);
	if (!entry) return;
	if (Date.now() > entry.resetAt) {
		loginAttempts.delete(key);
		return;
	}
	if (entry.count >= 8) {
		const minutes = Math.max(
			1,
			Math.ceil((entry.resetAt - Date.now()) / 60_000),
		);
		throw new Error(
			`Too many sign-in attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
		);
	}
}

function recordFailure(email: string) {
	const key = rateLimitKey(email);
	const entry = loginAttempts.get(key);
	if (!entry || Date.now() > entry.resetAt) {
		loginAttempts.set(key, { count: 1, resetAt: Date.now() + 10 * 60_000 });
		return;
	}
	entry.count += 1;
}

function clearFailures(email: string) {
	loginAttempts.delete(rateLimitKey(email));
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
}): Promise<CurrentUser> {
	if (!needsSetup()) {
		throw new Error("Setup has already been completed. Sign in instead.");
	}
	const email = input.email.trim().toLowerCase();
	const name = input.name.trim() || email.split("@")[0];
	const password = input.password;
	if (password.length < 8) {
		throw new Error("Use a password with at least 8 characters.");
	}

	const user: UserRow = {
		id: randomId(),
		email,
		name,
		password_hash: hashPassword(password),
		role: "admin",
		created_at: nowIso(),
		last_login_at: nowIso(),
	};
	getDb()
		.prepare(
			`INSERT INTO users (id, email, name, password_hash, role, created_at, last_login_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
		)
		.run(
			user.id,
			user.email,
			user.name,
			user.password_hash,
			user.role,
			user.created_at,
			user.last_login_at,
		);

	createSession(user.id, { ip: clientIp() });
	logActivity({
		userId: user.id,
		action: "setup",
		detail: "Created the first administrator account",
	});
	await ensureDemoContent().catch(() => undefined);
	return toCurrentUser(user);
}

export async function signIn(
	emailInput: string,
	password: string,
): Promise<CurrentUser> {
	const email = emailInput.trim().toLowerCase();
	assertNotThrottled(email);
	const user = getUserByEmail(email);
	if (!user || !verifyPassword(password, user.password_hash)) {
		recordFailure(email);
		throw new Error("Email or password is incorrect.");
	}
	clearFailures(email);
	const lastLogin = nowIso();
	getDb()
		.prepare("UPDATE users SET last_login_at = ? WHERE id = ?")
		.run(lastLogin, user.id);
	createSession(user.id, { ip: clientIp() });
	logActivity({ userId: user.id, action: "sign_in", detail: "Signed in" });
	await ensureDemoContent().catch(() => undefined);
	return toCurrentUser({ ...user, last_login_at: lastLogin });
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

export function changePassword(
	userId: string,
	currentPassword: string,
	newPassword: string,
): number {
	const user = getUserById(userId);
	if (!user) throw new Error("Account not found.");
	if (!verifyPassword(currentPassword, user.password_hash)) {
		throw new Error("Your current password is incorrect.");
	}
	if (newPassword.length < 8) {
		throw new Error("Use a password with at least 8 characters.");
	}
	if (newPassword === currentPassword) {
		throw new Error("Choose a password different from the current one.");
	}
	getDb()
		.prepare("UPDATE users SET password_hash = ? WHERE id = ?")
		.run(hashPassword(newPassword), userId);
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
		version: "0.1.0",
	};
}
