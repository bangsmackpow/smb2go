import type { Readable } from "node:stream";
import type { FileEntry, FileListing } from "#/lib/types";
import { logActivity } from "./activity";
import {
	getConnectionRow,
	toConnectionSummary,
	updateConnectionHealth,
} from "./connections";
import { getDb } from "./db";
import {
	assertEntryName,
	baseNameOf,
	displayPath,
	isSameOrInside,
	joinPath,
	normalizePath,
	parentOf,
} from "./paths";
import {
	driverFor,
	type ReadResult,
	type StorageError,
	toStorageError,
} from "./storage";

const OFFLINE_CODES = new Set([
	"AUTH_FAILED",
	"REFUSED",
	"UNREACHABLE",
	"DISCONNECTED",
	"TIMEOUT",
]);

async function withConnection<T>(
	connectionId: string,
	operation: (row: ReturnType<typeof getConnectionRow>) => Promise<T>,
): Promise<T> {
	const row = getConnectionRow(connectionId);
	try {
		const result = await operation(row);
		updateConnectionHealth(connectionId, true, null);
		return result;
	} catch (error) {
		const mapped = toStorageError(error);
		if (OFFLINE_CODES.has(mapped.code)) {
			updateConnectionHealth(connectionId, false, mapped.message);
		}
		throw mapped;
	}
}

function sortEntries(entries: FileEntry[]): FileEntry[] {
	return entries.sort((a, b) => {
		if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
		return a.name.localeCompare(b.name, undefined, {
			numeric: true,
			sensitivity: "base",
		});
	});
}

export async function listDirectory(
	connectionId: string,
	pathInput: string,
): Promise<FileListing> {
	const path = normalizePath(pathInput);
	return withConnection(connectionId, async (row) => {
		const raw = await driverFor(row).list(path);
		const entries: FileEntry[] = raw.map((entry) => ({
			name: entry.name,
			path: joinPath(path, entry.name),
			type: entry.type,
			size: entry.size,
			modifiedAt: entry.modifiedAt,
		}));
		return {
			connection: toConnectionSummary({
				...row,
				last_status: "online",
				last_checked_at: new Date().toISOString(),
			}),
			path,
			entries: sortEntries(entries),
		};
	});
}

export async function statEntry(connectionId: string, pathInput: string) {
	const path = normalizePath(pathInput);
	return withConnection(connectionId, async (row) => {
		const entry = await driverFor(row).stat(path);
		return { ...entry, path };
	});
}

export async function createFolder(
	connectionId: string,
	parentInput: string,
	nameInput: string,
	userId: string | null,
): Promise<FileEntry> {
	const parent = normalizePath(parentInput);
	const name = assertEntryName(nameInput);
	const path = joinPath(parent, name);
	return withConnection(connectionId, async (row) => {
		await driverFor(row).mkdir(path);
		logActivity({
			userId,
			action: "folder.create",
			connectionId,
			path,
			detail: `Created ${displayPath(path)}`,
		});
		return {
			name,
			path,
			type: "dir" as const,
			size: null,
			modifiedAt: new Date().toISOString(),
		};
	});
}

export async function renameEntry(
	connectionId: string,
	pathInput: string,
	newNameInput: string,
	userId: string | null,
): Promise<{ path: string; name: string }> {
	const path = normalizePath(pathInput);
	if (!path) throw new Error("The share root cannot be renamed.");
	const newName = assertEntryName(newNameInput);
	const target = joinPath(parentOf(path), newName);
	if (target === path) return { path, name: newName };

	return withConnection(connectionId, async (row) => {
		await driverFor(row).rename(path, target);
		rebaseShares(connectionId, path, target);
		logActivity({
			userId,
			action: "file.rename",
			connectionId,
			path: target,
			detail: `Renamed ${baseNameOf(path)} to ${newName}`,
		});
		return { path: target, name: newName };
	});
}

export async function deleteEntry(
	connectionId: string,
	pathInput: string,
	isDirectory: boolean,
	userId: string | null,
): Promise<void> {
	const path = normalizePath(pathInput);
	if (!path) throw new Error("The share root cannot be deleted.");
	if (isDirectory && path.split("/").length === 1) {
		// Allow deleting user-created top-level folders, but keep the demo root tidy.
	}
	return withConnection(connectionId, async (row) => {
		await driverFor(row).remove(path, isDirectory);
		const db = getDb();
		db.prepare(
			"DELETE FROM shares WHERE connection_id = ? AND (path = ? OR path LIKE ?)",
		).run(connectionId, path, `${path}/%`);
		logActivity({
			userId,
			action: "file.delete",
			connectionId,
			path,
			detail: `Deleted ${displayPath(path)}`,
		});
	});
}

export async function readFile(
	connectionId: string,
	pathInput: string,
): Promise<{ result: ReadResult; name: string; path: string }> {
	const path = normalizePath(pathInput);
	return withConnection(connectionId, async (row) => {
		const result = await driverFor(row).read(path);
		return { result, name: baseNameOf(path), path };
	});
}

export async function writeFile(
	connectionId: string,
	pathInput: string,
	stream: Readable,
	userId: string | null,
): Promise<{ path: string; name: string; size: number | null }> {
	const path = normalizePath(pathInput);
	if (!path) throw new Error("Choose a file name.");
	return withConnection(connectionId, async (row) => {
		const driver = driverFor(row);
		await driver.write(path, stream);
		let size: number | null = null;
		try {
			const stat = await driver.stat(path);
			size = stat.size;
		} catch {
			// The upload already succeeded; size is cosmetic.
		}
		logActivity({
			userId,
			action: "file.upload",
			connectionId,
			path,
			detail: `Uploaded ${baseNameOf(path)}${size ? ` (${size} bytes)` : ""}`,
		});
		return { path, name: baseNameOf(path), size };
	});
}

export function logDownload(input: {
	userId: string | null;
	connectionId: string;
	path: string;
	detail: string;
}) {
	logActivity({
		userId: input.userId,
		action: "file.download",
		connectionId: input.connectionId,
		path: input.path,
		detail: input.detail,
	});
}

export function logShareDownload(input: {
	userId: string | null;
	connectionId: string;
	path: string;
	detail: string;
}) {
	logActivity({
		userId: input.userId,
		action: "share.download",
		connectionId: input.connectionId,
		path: input.path,
		detail: input.detail,
	});
}

function rebaseShares(connectionId: string, from: string, to: string) {
	const db = getDb();
	const rows = db
		.prepare(
			"SELECT id, path FROM shares WHERE connection_id = ? AND (path = ? OR path LIKE ?)",
		)
		.all(connectionId, from, `${from}/%`) as unknown as {
		id: string;
		path: string;
	}[];
	for (const row of rows) {
		const nextPath = isSameOrInside(from, row.path)
			? row.path === from
				? to
				: `${to}${row.path.slice(from.length)}`
			: row.path;
		db.prepare("UPDATE shares SET path = ? WHERE id = ?").run(nextPath, row.id);
	}
}

export function isNotFound(error: unknown): error is StorageError {
	return (
		error instanceof Error &&
		"code" in error &&
		(error as StorageError).code === "NOT_FOUND"
	);
}
