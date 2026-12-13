import type {
	ConnectionInput,
	ConnectionSummary,
	ConnectionTestResult,
	DashboardData,
} from "#/lib/types";
import { listActivity, logActivity } from "./activity";
import { getDataDir } from "./config";
import { decryptSecret, encryptSecret, randomId } from "./crypto";
import { boolFromDb, type ConnectionRow, getDb, nowIso } from "./db";
import { normalizePath } from "./paths";
import {
	driverFor,
	evictSmbClient,
	StorageError,
	toStorageError,
} from "./storage";
import { getTransportInfo } from "./transport";

export function toConnectionSummary(row: ConnectionRow): ConnectionSummary {
	return {
		id: row.id,
		name: row.name,
		driver: row.driver,
		host: row.host,
		port: row.port,
		share: row.share,
		basePath: row.base_path,
		domain: row.domain,
		username: row.username,
		rootPath: row.root_path,
		enabled: boolFromDb(row.enabled),
		status: row.last_status,
		lastCheckedAt: row.last_checked_at,
		lastError: row.last_error,
		createdAt: row.created_at,
	};
}

export function listConnectionRows(): ConnectionRow[] {
	return getDb()
		.prepare("SELECT * FROM connections ORDER BY created_at ASC")
		.all() as unknown as ConnectionRow[];
}

export function getConnectionRow(id: string): ConnectionRow {
	const row = getDb()
		.prepare("SELECT * FROM connections WHERE id = ? LIMIT 1")
		.get(id) as unknown as ConnectionRow | undefined;
	if (!row) {
		throw new StorageError(
			"That connection no longer exists.",
			"NOT_FOUND",
			404,
		);
	}
	return row;
}

export function listConnections(): ConnectionSummary[] {
	return listConnectionRows().map(toConnectionSummary);
}

export function assertConnectionInput(input: ConnectionInput) {
	const name = input.name?.trim();
	if (!name) throw new Error("Give the connection a name.");
	if (name.length > 80)
		throw new Error("Connection names must be 80 characters or fewer.");

	if (input.driver === "smb") {
		if (!input.host?.trim())
			throw new Error("Enter the SMB host name or IP address.");
		if (!input.share?.trim()) throw new Error("Enter the share name.");
		if (!input.username?.trim())
			throw new Error("Enter the service account username.");
	}
	if (input.driver === "local" && !input.rootPath?.trim()) {
		throw new Error("Enter the local folder path.");
	}
	if (
		input.port !== undefined &&
		(!Number.isInteger(input.port) || input.port < 1 || input.port > 65535)
	) {
		throw new Error("Ports must be between 1 and 65535.");
	}
}

export function saveConnection(
	input: ConnectionInput,
	userId: string | null,
): ConnectionSummary {
	assertConnectionInput(input);
	const db = getDb();
	const name = input.name.trim();
	const driver = input.driver;
	const basePath = normalizePath(input.basePath ?? "");
	const host = driver === "smb" ? (input.host?.trim() ?? null) : null;
	const share = driver === "smb" ? (input.share?.trim() ?? null) : null;
	const port = driver === "smb" ? (input.port ?? 445) : null;
	const domain = driver === "smb" ? (input.domain?.trim() ?? null) : null;
	const username = driver === "smb" ? (input.username?.trim() ?? null) : null;
	const rootPath =
		driver === "local"
			? input.rootPath?.trim() || `${getDataDir()}/demo`
			: null;

	if (input.id) {
		const existing = getConnectionRow(input.id);
		const passwordEnc =
			driver === "smb" && input.password
				? encryptSecret(input.password)
				: driver === "smb"
					? (existing.password_enc ?? null)
					: null;
		db.prepare(
			`UPDATE connections SET
         name = ?, driver = ?, host = ?, port = ?, share = ?, base_path = ?,
         domain = ?, username = ?, password_enc = ?, root_path = ?,
         last_status = 'unknown', last_checked_at = NULL, last_error = NULL
       WHERE id = ?`,
		).run(
			name,
			driver,
			host,
			port,
			share,
			basePath,
			domain,
			username,
			passwordEnc,
			rootPath,
			input.id,
		);
		evictSmbClient(input.id);
		logActivity({
			userId,
			action: "connection.update",
			connectionId: input.id,
			detail: `Updated ${name}`,
		});
		return toConnectionSummary(getConnectionRow(input.id));
	}

	const id = randomId();
	const passwordEnc =
		driver === "smb" && input.password ? encryptSecret(input.password) : null;
	db.prepare(
		`INSERT INTO connections
       (id, name, driver, host, port, share, base_path, domain, username, password_enc,
        root_path, enabled, last_status, created_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'unknown', ?, ?)`,
	).run(
		id,
		name,
		driver,
		host,
		port,
		share,
		basePath,
		domain,
		username,
		passwordEnc,
		rootPath,
		nowIso(),
		userId,
	);
	logActivity({
		userId,
		action: "connection.create",
		connectionId: id,
		detail: `Added ${name}`,
	});
	return toConnectionSummary(getConnectionRow(id));
}

export function deleteConnection(id: string, userId: string | null): void {
	const row = getConnectionRow(id);
	getDb().prepare("DELETE FROM connections WHERE id = ?").run(id);
	evictSmbClient(id);
	logActivity({
		userId,
		action: "connection.delete",
		detail: `Removed ${row.name}`,
	});
}

function draftRow(input: ConnectionInput): ConnectionRow {
	return {
		id: input.id ?? "draft",
		name: input.name,
		driver: input.driver,
		host: input.host?.trim() || null,
		port: input.port ?? 445,
		share: input.share?.trim() || null,
		base_path: normalizePath(input.basePath ?? ""),
		domain: input.domain?.trim() || null,
		username: input.username?.trim() || null,
		password_enc:
			input.driver === "smb" && input.password
				? encryptSecret(input.password)
				: null,
		root_path: input.rootPath?.trim() || null,
		enabled: 1,
		last_status: "unknown",
		last_checked_at: null,
		last_error: null,
		created_at: nowIso(),
		created_by: null,
	};
}

export async function testDraftConnection(
	input: ConnectionInput,
): Promise<ConnectionTestResult> {
	assertConnectionInput(input);
	let password = input.password ?? "";
	if (input.id && input.driver === "smb" && !password) {
		const existing = getConnectionRow(input.id);
		password = existing.password_enc
			? decryptSecret(existing.password_enc)
			: "";
	}
	const row = draftRow({ ...input, password });
	const started = Date.now();
	try {
		await driverFor(row).test();
		const latencyMs = Date.now() - started;
		const target =
			row.driver === "smb"
				? `\\\\${row.host}\\${row.share}`
				: (row.root_path ?? "local folder");
		return {
			ok: true,
			latencyMs,
			message: `Connected to ${target} in ${latencyMs} ms.`,
		};
	} catch (error) {
		const mapped = toStorageError(error);
		return {
			ok: false,
			latencyMs: Date.now() - started,
			message: mapped.message,
		};
	}
}

export async function testSavedConnection(
	id: string,
): Promise<ConnectionTestResult> {
	const row = getConnectionRow(id);
	const started = Date.now();
	try {
		await driverFor(row).test();
		const latencyMs = Date.now() - started;
		updateConnectionHealth(id, true, null);
		return {
			ok: true,
			latencyMs,
			message: `Connected in ${latencyMs} ms.`,
		};
	} catch (error) {
		const mapped = toStorageError(error);
		updateConnectionHealth(id, false, mapped.message);
		return {
			ok: false,
			latencyMs: Date.now() - started,
			message: mapped.message,
		};
	}
}

export function updateConnectionHealth(
	id: string,
	ok: boolean,
	error: string | null,
) {
	try {
		getDb()
			.prepare(
				"UPDATE connections SET last_status = ?, last_checked_at = ?, last_error = ? WHERE id = ?",
			)
			.run(ok ? "online" : "offline", nowIso(), error, id);
	} catch {
		// Health updates are best effort.
	}
}

export function getDashboard(): DashboardData {
	const connections = listConnections();
	const db = getDb();
	const now = nowIso();
	const activeSharesRow = db
		.prepare(
			`SELECT COUNT(*) AS count FROM shares
       WHERE revoked_at IS NULL
         AND (expires_at IS NULL OR expires_at > ?)
         AND (max_downloads IS NULL OR download_count < max_downloads)`,
		)
		.get(now) as { count: number } | undefined;

	const downloadsRow = db
		.prepare(
			`SELECT COUNT(*) AS count FROM activity
       WHERE action IN ('file.download', 'share.download') AND created_at >= ?`,
		)
		.get(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()) as
		| { count: number }
		| undefined;

	return {
		connections,
		onlineCount: connections.filter(
			(connection) => connection.status === "online",
		).length,
		activeShares: Number(activeSharesRow?.count ?? 0),
		downloads: Number(downloadsRow?.count ?? 0),
		recentActivity: listActivity(8),
		transport: getTransportInfo(),
		storageConnections: connections.length,
	};
}
