import { getDb, nowIso } from "./db";

export interface RateLimitState {
	allowed: boolean;
	retryAfterSeconds: number;
	remaining: number;
}

interface RateLimitRow {
	key: string;
	count: number;
	reset_at: string;
}

function rowFor(key: string): RateLimitRow | null {
	const row = getDb()
		.prepare("SELECT key, count, reset_at FROM rate_limits WHERE key = ?")
		.get(key) as RateLimitRow | undefined;
	if (!row) return null;
	if (Date.parse(row.reset_at) <= Date.now()) {
		getDb().prepare("DELETE FROM rate_limits WHERE key = ?").run(key);
		return null;
	}
	return row;
}

export function inspectRateLimit(key: string, limit: number): RateLimitState {
	const row = rowFor(key);
	if (!row) {
		return { allowed: true, retryAfterSeconds: 0, remaining: limit };
	}
	const remaining = Math.max(0, limit - row.count);
	return {
		allowed: row.count < limit,
		retryAfterSeconds: Math.max(
			1,
			Math.ceil((Date.parse(row.reset_at) - Date.now()) / 1000),
		),
		remaining,
	};
}

export function registerRateLimitFailure(key: string, windowSeconds: number) {
	const db = getDb();
	const now = Date.now();
	db.prepare("DELETE FROM rate_limits WHERE reset_at <= ?").run(nowIso());

	const existing = rowFor(key);
	if (!existing) {
		db.prepare(
			"INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at",
		).run(key, new Date(now + windowSeconds * 1000).toISOString());
		return;
	}
	db.prepare("UPDATE rate_limits SET count = count + 1 WHERE key = ?").run(key);
}

export function clearRateLimit(key: string) {
	getDb().prepare("DELETE FROM rate_limits WHERE key = ?").run(key);
}

export function describeRetry(seconds: number): string {
	const minutes = Math.max(1, Math.ceil(seconds / 60));
	return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}
