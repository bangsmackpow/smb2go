import { redirect } from "@tanstack/react-router";
import {
	deleteCookie,
	getCookie,
	setCookie,
} from "@tanstack/react-start/server";
import type { CurrentUser } from "#/lib/types";
import { hashToken, randomId, randomToken } from "./crypto";
import { getDb, nowIso, type UserRow } from "./db";
import { isSecureRequest } from "./request";

const SESSION_COOKIE = "smb2go_session";
const SESSION_TTL_DAYS = 30;
const SESSION_TTL_SECONDS = SESSION_TTL_DAYS * 24 * 60 * 60;

export function toCurrentUser(row: UserRow): CurrentUser {
	return {
		id: row.id,
		email: row.email,
		name: row.name,
		role: row.role,
	};
}

function cookieOptions(maxAge: number) {
	return {
		httpOnly: true,
		sameSite: "lax" as const,
		path: "/",
		secure: isSecureRequest(),
		maxAge,
	};
}

export function createSession(
	userId: string,
	meta?: { ip?: string | null; userAgent?: string | null },
) {
	const db = getDb();
	const token = randomToken(32);
	const now = new Date();
	const expires = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
	db.prepare(
		`INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
	).run(
		randomId(),
		userId,
		hashToken(token),
		now.toISOString(),
		expires.toISOString(),
		meta?.ip ?? null,
		meta?.userAgent ?? null,
	);
	setCookie(SESSION_COOKIE, token, cookieOptions(SESSION_TTL_SECONDS));
	return token;
}

export function getSessionToken(): string | null {
	try {
		return getCookie(SESSION_COOKIE) ?? null;
	} catch {
		return null;
	}
}

export function getSessionUser(): CurrentUser | null {
	const token = getSessionToken();
	if (!token) return null;
	const db = getDb();
	const row = db
		.prepare(
			`SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?
       LIMIT 1`,
		)
		.get(hashToken(token), nowIso()) as unknown as UserRow | undefined;
	return row ? toCurrentUser(row) : null;
}

export function requireUser(): CurrentUser {
	const user = getSessionUser();
	if (!user) {
		throw redirect({ to: "/login" });
	}
	return user;
}

export function destroySession(): void {
	const token = getSessionToken();
	if (token) {
		try {
			getDb()
				.prepare("DELETE FROM sessions WHERE token_hash = ?")
				.run(hashToken(token));
		} catch {
			// Ignore cleanup failures.
		}
	}
	try {
		deleteCookie(SESSION_COOKIE, { path: "/" });
	} catch {
		// Ignore.
	}
}

export function deleteOtherSessions(userId: string): number {
	const db = getDb();
	const token = getSessionToken();
	const currentHash = token ? hashToken(token) : "";
	const result = db
		.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?")
		.run(userId, currentHash);
	return Number(result.changes ?? 0);
}

export function pruneExpiredSessions(): void {
	try {
		getDb().prepare("DELETE FROM sessions WHERE expires_at <= ?").run(nowIso());
	} catch {
		// Ignore.
	}
}
