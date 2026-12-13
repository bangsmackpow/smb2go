import type { ActivityItem } from "#/lib/types";
import { randomId } from "./crypto";
import { type ActivityRow, getDb, nowIso } from "./db";
import { clientIp } from "./request";

interface LogInput {
	userId?: string | null;
	action: string;
	detail?: string | null;
	connectionId?: string | null;
	path?: string | null;
}

export function logActivity(input: LogInput): void {
	try {
		const db = getDb();
		db.prepare(
			`INSERT INTO activity (id, user_id, action, detail, connection_id, path, ip, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		).run(
			randomId(),
			input.userId ?? null,
			input.action,
			input.detail ?? null,
			input.connectionId ?? null,
			input.path ?? null,
			clientIp(),
			nowIso(),
		);
	} catch {
		// Activity logging must never break the request.
	}
}

export function listActivity(limit = 100): ActivityItem[] {
	const db = getDb();
	const rows = db
		.prepare(
			`SELECT a.*, u.email AS user_email, c.name AS connection_name
       FROM activity a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN connections c ON c.id = a.connection_id
       ORDER BY a.created_at DESC
       LIMIT ?`,
		)
		.all(limit) as unknown as (ActivityRow & {
		user_email: string | null;
		connection_name: string | null;
	})[];

	return rows.map((row) => ({
		id: row.id,
		action: row.action,
		detail: row.detail,
		connectionId: row.connection_id,
		connectionName: row.connection_name,
		path: row.path,
		userEmail: row.user_email,
		createdAt: row.created_at,
	}));
}

export function countDownloadsSince(isoDate: string): number {
	const db = getDb();
	const row = db
		.prepare(
			`SELECT COUNT(*) AS count FROM activity
       WHERE (action = 'file.download' OR action = 'share.download') AND created_at >= ?`,
		)
		.get(isoDate) as { count: number } | undefined;
	return Number(row?.count ?? 0);
}
