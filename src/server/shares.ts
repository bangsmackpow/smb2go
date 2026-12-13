import { getCookie, setCookie } from "@tanstack/react-start/server";
import type {
	FileEntry,
	PublicShareInfo,
	PublicShareView,
	ShareStatus,
	ShareSummary,
} from "#/lib/types";
import { logActivity } from "./activity";
import { getConnectionRow, updateConnectionHealth } from "./connections";
import {
	hashPassword,
	hashToken,
	randomId,
	randomToken,
	verifyPassword,
} from "./crypto";
import {
	boolFromDb,
	type ConnectionRow,
	getDb,
	nowIso,
	type ShareRow,
} from "./db";
import {
	baseNameOf,
	displayPath,
	isSameOrInside,
	joinPath,
	normalizePath,
	pathSegments,
} from "./paths";
import {
	clearRateLimit,
	inspectRateLimit,
	registerRateLimitFailure,
} from "./rate-limit";
import { clientIp, isSecureRequest } from "./request";
import { driverFor, toStorageError } from "./storage";

interface ShareJoinRow extends ShareRow {
	connection_name: string;
	connection_enabled: number;
	connection_status: ConnectionRow["last_status"];
	created_by_email: string | null;
}

const GRANT_TTL_SECONDS = 12 * 60 * 60;

function grantCookieName(shareId: string): string {
	return `smb2go_sg_${shareId}`;
}

function shareState(
	row: Pick<
		ShareRow,
		"revoked_at" | "expires_at" | "max_downloads" | "download_count"
	>,
): ShareStatus {
	if (row.revoked_at) return "revoked";
	if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now())
		return "expired";
	if (row.max_downloads !== null && row.download_count >= row.max_downloads)
		return "exhausted";
	return "active";
}

function toSummary(row: ShareJoinRow): ShareSummary {
	return {
		id: row.id,
		token: row.token,
		name: row.name,
		path: row.path,
		kind: row.kind,
		connectionId: row.connection_id,
		connectionName: row.connection_name,
		hasPassword: Boolean(row.password_hash),
		expiresAt: row.expires_at,
		maxDownloads: row.max_downloads,
		downloadCount: row.download_count,
		revokedAt: row.revoked_at,
		createdAt: row.created_at,
		status: shareState(row),
	};
}

export function listShares(): ShareSummary[] {
	const rows = getDb()
		.prepare(
			`SELECT s.*, c.name AS connection_name, c.enabled AS connection_enabled,
              c.last_status AS connection_status, u.email AS created_by_email
       FROM shares s
       JOIN connections c ON c.id = s.connection_id
       LEFT JOIN users u ON u.id = s.created_by
       ORDER BY s.created_at DESC`,
		)
		.all() as unknown as ShareJoinRow[];
	return rows.map(toSummary);
}

export function getShareRowByToken(token: string): ShareJoinRow | null {
	const row = getDb()
		.prepare(
			`SELECT s.*, c.name AS connection_name, c.enabled AS connection_enabled,
              c.last_status AS connection_status, u.email AS created_by_email
       FROM shares s
       JOIN connections c ON c.id = s.connection_id
       LEFT JOIN users u ON u.id = s.created_by
       WHERE s.token = ? LIMIT 1`,
		)
		.get(token) as unknown as ShareJoinRow | undefined;
	return row ?? null;
}

export async function createShare(
	input: {
		connectionId: string;
		path: string;
		password?: string;
		expiresAt?: string | null;
		maxDownloads?: number | null;
	},
	userId: string | null,
): Promise<ShareSummary> {
	const connection = getConnectionRow(input.connectionId);
	const path = normalizePath(input.path);
	if (!path) throw new Error("Choose a file or folder to share.");
	const driver = driverFor(connection);
	const stat = await driver.stat(path);

	let expiresAt: string | null = null;
	if (input.expiresAt) {
		const date = new Date(input.expiresAt);
		if (Number.isNaN(date.getTime()))
			throw new Error("That expiry date is not valid.");
		if (date.getTime() <= Date.now())
			throw new Error("Choose an expiry date in the future.");
		expiresAt = date.toISOString();
	}

	let maxDownloads: number | null = null;
	if (input.maxDownloads !== undefined && input.maxDownloads !== null) {
		const value = Number(input.maxDownloads);
		if (!Number.isInteger(value) || value < 1) {
			throw new Error("Download limits must be a whole number of at least 1.");
		}
		maxDownloads = value;
	}

	const password = input.password?.trim();
	if (password && password.length < 10) {
		throw new Error("Use a share password with at least 10 characters.");
	}

	const db = getDb();
	let token = randomToken(16);
	for (let attempt = 0; attempt < 4; attempt += 1) {
		const clash = db
			.prepare("SELECT id FROM shares WHERE token = ?")
			.get(token) as { id: string } | undefined;
		if (!clash) break;
		token = randomToken(16);
	}

	const id = randomId();
	const name = baseNameOf(path) || connection.name;
	db.prepare(
		`INSERT INTO shares
      (id, token, connection_id, path, name, kind, created_by, password_hash,
       expires_at, max_downloads, download_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
	).run(
		id,
		token,
		input.connectionId,
		path,
		name,
		stat.type,
		userId,
		password ? await hashPassword(password) : null,
		expiresAt,
		maxDownloads,
		nowIso(),
	);

	logActivity({
		userId,
		action: "share.create",
		connectionId: input.connectionId,
		path,
		detail: `Shared ${displayPath(path)}${password ? " with a password" : ""}`,
	});

	const row = getShareRowByToken(token);
	if (!row) throw new Error("The share could not be created.");
	return toSummary(row);
}

export function revokeShare(id: string, userId: string | null): void {
	const db = getDb();
	const row = db
		.prepare(
			`SELECT s.*, c.name AS connection_name FROM shares s
       JOIN connections c ON c.id = s.connection_id WHERE s.id = ?`,
		)
		.get(id) as unknown as ShareRow | undefined;
	if (!row) throw new Error("That share no longer exists.");
	db.prepare("UPDATE shares SET revoked_at = ? WHERE id = ?").run(nowIso(), id);
	db.prepare("DELETE FROM share_grants WHERE share_id = ?").run(id);
	logActivity({
		userId,
		action: "share.revoke",
		connectionId: row.connection_id,
		path: row.path,
		detail: `Revoked the link for ${row.name}`,
	});
}

function hasGrant(shareId: string): boolean {
	let token: string | null = null;
	try {
		token = getCookie(grantCookieName(shareId)) ?? null;
	} catch {
		return false;
	}
	if (!token) return false;
	const row = getDb()
		.prepare(
			"SELECT id FROM share_grants WHERE share_id = ? AND token_hash = ? AND expires_at > ? LIMIT 1",
		)
		.get(shareId, hashToken(token), nowIso()) as { id: string } | undefined;
	return Boolean(row);
}

function createGrant(shareId: string): void {
	const db = getDb();
	const token = randomToken(32);
	const expires = new Date(Date.now() + GRANT_TTL_SECONDS * 1000);
	db.prepare(
		"INSERT INTO share_grants (id, share_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
	).run(randomId(), shareId, hashToken(token), expires.toISOString(), nowIso());
	setCookie(grantCookieName(shareId), token, {
		httpOnly: true,
		sameSite: "lax",
		path: "/",
		secure: isSecureRequest(),
		maxAge: GRANT_TTL_SECONDS,
	});
}

const SHARE_UNLOCK_WINDOW_SECONDS = 15 * 60;

function shareUnlockKeys(shareId: string) {
	const ip = clientIp() ?? "unknown";
	return {
		ip: `share:${shareId}:ip:${ip}`,
		global: `share:${shareId}:global`,
	};
}

function shareThrottleSeconds(shareId: string): number {
	const keys = shareUnlockKeys(shareId);
	let retry = 0;
	for (const [key, limit] of [
		[keys.ip, 8],
		[keys.global, 40],
	] as const) {
		const state = inspectRateLimit(key, limit);
		if (!state.allowed) retry = Math.max(retry, state.retryAfterSeconds);
	}
	return retry;
}

function recordShareFailure(shareId: string) {
	const keys = shareUnlockKeys(shareId);
	registerRateLimitFailure(keys.ip, SHARE_UNLOCK_WINDOW_SECONDS);
	registerRateLimitFailure(keys.global, SHARE_UNLOCK_WINDOW_SECONDS);
}

function clearShareFailures(shareId: string) {
	const keys = shareUnlockKeys(shareId);
	clearRateLimit(keys.ip);
	clearRateLimit(keys.global);
}

function emptyView(
	error: PublicShareView["error"],
	locked = false,
	share: PublicShareInfo | null = null,
	retryAfterSeconds = 0,
): PublicShareView {
	return {
		locked,
		error,
		share,
		path: "",
		entries: [],
		breadcrumbs: [],
		retryAfterSeconds,
	};
}

function shareInfo(
	row: ShareJoinRow,
	size: number | null,
	modifiedAt: string | null,
): PublicShareInfo {
	return {
		token: row.token,
		name: row.name,
		path: row.path,
		kind: row.kind,
		size,
		modifiedAt,
		connectionName: row.connection_name,
		hasPassword: Boolean(row.password_hash),
		expiresAt: row.expires_at,
		downloadCount: row.download_count,
		maxDownloads: row.max_downloads,
	};
}

export async function getPublicShare(
	token: string,
	requestedPath: string,
	password?: string,
): Promise<PublicShareView> {
	const row = getShareRowByToken(token);
	if (!row) return emptyView("not_found");
	const state = shareState(row);
	if (state === "revoked") return emptyView("revoked");
	if (state === "expired") return emptyView("expired");
	if (state === "exhausted") return emptyView("exhausted");
	if (!boolFromDb(row.connection_enabled))
		return emptyView("connection_offline");

	const needsPassword = Boolean(row.password_hash) && !hasGrant(row.id);
	if (needsPassword) {
		if (!password) {
			return emptyView(null, true, shareInfo(row, null, null));
		}
		const retryAfterSeconds = shareThrottleSeconds(row.id);
		if (retryAfterSeconds > 0) {
			return emptyView(
				null,
				true,
				shareInfo(row, null, null),
				retryAfterSeconds,
			);
		}
		if (
			!row.password_hash ||
			!(await verifyPassword(password, row.password_hash))
		) {
			recordShareFailure(row.id);
			return emptyView(null, true, shareInfo(row, null, null));
		}
		clearShareFailures(row.id);
		createGrant(row.id);
	}

	const connection = getConnectionRow(row.connection_id);
	const driver = driverFor(connection);
	const relative = normalizePath(requestedPath);

	try {
		const stat = await driver.stat(row.path);
		if (stat.type === "file") {
			return {
				locked: false,
				error: null,
				share: shareInfo(row, stat.size, stat.modifiedAt),
				path: "",
				entries: [],
				breadcrumbs: [],
				retryAfterSeconds: 0,
			};
		}

		const absolute = joinPath(row.path, relative);
		const raw = await driver.list(absolute);
		const entries: FileEntry[] = raw
			.map((entry) => ({
				name: entry.name,
				path: internationalRelativePath(
					row.path,
					joinPath(absolute, entry.name),
				),
				type: entry.type,
				size: entry.size,
				modifiedAt: entry.modifiedAt,
			}))
			.sort((a, b) => {
				if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
				return a.name.localeCompare(b.name, undefined, {
					numeric: true,
					sensitivity: "base",
				});
			});

		updateConnectionHealth(row.connection_id, true, null);
		return {
			locked: false,
			error: null,
			share: shareInfo(row, null, null),
			path: relative,
			entries,
			breadcrumbs: buildBreadcrumbs(row.path, relative),
			retryAfterSeconds: 0,
		};
	} catch (error) {
		const mapped = toStorageError(error);
		updateConnectionHealth(row.connection_id, false, mapped.message);
		return {
			locked: false,
			error: "connection_offline",
			share: shareInfo(row, null, null),
			path: relative,
			entries: [],
			breadcrumbs: buildBreadcrumbs(row.path, relative),
			retryAfterSeconds: 0,
		};
	}
}

function internationalRelativePath(
	shareRoot: string,
	absolute: string,
): string {
	if (!isSameOrInside(shareRoot, absolute)) return "";
	if (shareRoot === absolute) return "";
	return absolute.slice(shareRoot.length).replace(/^\/+/, "");
}

function buildBreadcrumbs(shareRoot: string, relative: string) {
	const rootName = baseNameOf(shareRoot) || "Shared folder";
	return [
		{ name: rootName, path: "" },
		...pathSegments(relative).map((segment) => ({
			name: segment.name,
			path: segment.path,
		})),
	];
}

export interface ShareDownloadTarget {
	share: ShareJoinRow;
	absolutePath: string;
	name: string;
	size: number | null;
	isDirectory: boolean;
}

export async function authorizeShareDownload(
	token: string,
	requestedPath: string,
): Promise<ShareDownloadTarget> {
	const row = getShareRowByToken(token);
	if (!row) throw new Error("That link is not valid.");
	const state = shareState(row);
	if (state === "revoked") throw new Error("This link has been revoked.");
	if (state === "expired") throw new Error("This link has expired.");
	if (state === "exhausted")
		throw new Error("This link has reached its download limit.");
	if (!boolFromDb(row.connection_enabled))
		throw new Error("The storage connection is offline.");

	if (row.password_hash && !hasGrant(row.id)) {
		throw new Error("Enter the password to download this share.");
	}

	const relative = normalizePath(requestedPath);
	const connection = getConnectionRow(row.connection_id);
	const driver = driverFor(connection);

	let absolute: string;
	if (row.kind === "file") {
		absolute = row.path;
	} else {
		absolute = joinPath(row.path, relative);
		if (!isSameOrInside(row.path, absolute))
			throw new Error("That path is outside the share.");
	}

	const stat = await driver.stat(absolute);
	return {
		share: row,
		absolutePath: absolute,
		name: baseNameOf(absolute) || row.name,
		size: stat.type === "dir" ? null : stat.size,
		isDirectory: stat.type === "dir",
	};
}

export function incrementShareDownload(
	row: ShareJoinRow,
	requestedPath: string,
): void {
	const db = getDb();
	const result = db
		.prepare(
			`UPDATE shares SET download_count = download_count + 1
       WHERE id = ? AND (max_downloads IS NULL OR download_count < max_downloads)`,
		)
		.run(row.id);
	if (Number(result.changes ?? 0) === 0) {
		throw new Error("This link has reached its download limit.");
	}
	logActivity({
		userId: null,
		action: "share.download",
		connectionId: row.connection_id,
		path: joinPath(row.path, requestedPath),
		detail: `Public download of ${row.name}`,
	});
}
