import { randomUUID } from "node:crypto";
import { createWriteStream, mkdirSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createAuthProvider } from "@winlinux/auth";
import { connect, type SMBSession, SmbNotFoundError } from "@winlinux/smb2";
import { getDataDir } from "../config";
import { joinPath } from "../paths";
import {
	type ReadResult,
	type SmbConfig,
	type StorageDriver,
	type StorageEntry,
	StorageError,
	toStorageError,
} from "./types";

interface CachedSession {
	session: SMBSession;
	signature: string;
}

const sessions = new Map<string, CachedSession>();
const READ_CHUNK_BYTES = 8 * 1024 * 1024;

function signatureOf(config: SmbConfig): string {
	return [
		config.host,
		config.port,
		config.domain,
		config.username,
		config.password,
	].join("\u0000");
}

async function createSession(config: SmbConfig): Promise<SMBSession> {
	return connect({
		host: config.host,
		port: config.port,
		authProvider: createAuthProvider("ntlm"),
		credentials: {
			username: config.username,
			password: config.password,
			domain: config.domain || "",
		},
		signing: "auto",
		connectTimeoutMs: 12_000,
		requestTimeoutMs: 30_000,
	});
}

async function sessionFor(config: SmbConfig): Promise<SMBSession> {
	const signature = signatureOf(config);
	const cached = sessions.get(config.connectionId);
	if (cached && cached.signature === signature) return cached.session;
	if (cached) {
		await cached.session.close().catch(() => undefined);
		sessions.delete(config.connectionId);
	}
	const session = await createSession(config);
	sessions.set(config.connectionId, { session, signature });
	return session;
}

export function evictSmbClient(connectionId: string) {
	const cached = sessions.get(connectionId);
	if (!cached) return;
	void cached.session.close().catch(() => undefined);
	sessions.delete(connectionId);
}

function withTimeout<T>(
	promise: Promise<T>,
	ms: number,
	message: string,
): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const timer = setTimeout(
			() => reject(new StorageError(message, "TIMEOUT", 504)),
			ms,
		);
		promise.then(
			(value) => {
				clearTimeout(timer);
				resolve(value);
			},
			(error) => {
				clearTimeout(timer);
				reject(error);
			},
		);
	});
}

export class SmbDriver implements StorageDriver {
	private readonly config: SmbConfig;

	constructor(config: SmbConfig) {
		this.config = config;
	}

	private remote(relative: string): string {
		return joinPath(this.config.basePath, relative);
	}

	private async run<T>(
		operation: (session: SMBSession) => Promise<T>,
		timeoutMs = 30_000,
	): Promise<T> {
		try {
			const session = await withTimeout(
				sessionFor(this.config),
				12_000,
				"Connecting to the SMB server timed out.",
			);
			return await withTimeout(
				operation(session),
				timeoutMs,
				"The SMB server timed out.",
			);
		} catch (error) {
			evictSmbClient(this.config.connectionId);
			throw toStorageError(error);
		}
	}

	list(relative: string): Promise<StorageEntry[]> {
		return this.run(async (session) => {
			const entries = await session.list(
				this.config.share,
				this.remote(relative),
			);
			return entries
				.filter((entry) => entry.name !== "." && entry.name !== "..")
				.map((entry) => ({
					name: entry.name,
					type: entry.isDirectory ? ("dir" as const) : ("file" as const),
					size: entry.isDirectory ? null : Number(entry.sizeBytes),
					modifiedAt: entry.mtime ? entry.mtime.toISOString() : null,
				}));
		});
	}

	stat(relative: string): Promise<StorageEntry> {
		return this.run(async (session) => {
			const stats = await session.stat(
				this.config.share,
				this.remote(relative),
			);
			const name = relative ? relative.split("/").pop() : this.config.share;
			return {
				name: name ?? "share",
				type: stats.isDirectory ? ("dir" as const) : ("file" as const),
				size: stats.isDirectory ? null : Number(stats.sizeBytes),
				modifiedAt: stats.mtime ? stats.mtime.toISOString() : null,
			};
		});
	}

	read(relative: string): Promise<ReadResult> {
		return this.run(async (session) => {
			const remote = this.remote(relative);
			const stats = await session.stat(this.config.share, remote);
			if (stats.isDirectory) {
				throw new StorageError(
					"Folders cannot be downloaded as a file.",
					"IS_DIRECTORY",
					400,
				);
			}
			const size = Number(stats.sizeBytes);
			const share = this.config.share;
			const connectionId = this.config.connectionId;

			async function* chunks() {
				let offset = 0;
				try {
					while (offset < size) {
						const length = Math.min(READ_CHUNK_BYTES, size - offset);
						const buffer = await withTimeout(
							session.readRange(share, remote, offset, length),
							30_000,
							"The SMB server timed out while reading.",
						);
						if (buffer.length === 0) break;
						offset += buffer.length;
						yield buffer;
					}
				} catch (error) {
					evictSmbClient(connectionId);
					throw toStorageError(error);
				}
			}

			return { stream: Readable.from(chunks()), size };
		});
	}

	write(relative: string, stream: Readable): Promise<void> {
		return this.run(async (session) => {
			const tempDir = path.join(getDataDir(), "uploads");
			mkdirSync(tempDir, { recursive: true });
			const tempFile = path.join(tempDir, `.upload-${randomUUID()}.tmp`);
			try {
				await pipeline(stream, createWriteStream(tempFile, { mode: 0o600 }));
				await session.upload(
					tempFile,
					this.config.share,
					this.remote(relative),
				);
			} finally {
				await rm(tempFile, { force: true }).catch(() => undefined);
			}
		}, 10 * 60_000);
	}

	mkdir(relative: string): Promise<void> {
		return this.run((session) =>
			session.mkdir(this.config.share, this.remote(relative)),
		);
	}

	async remove(relative: string, isDirectory: boolean): Promise<void> {
		if (!isDirectory) {
			await this.run((session) =>
				session.deleteFile(this.config.share, this.remote(relative)),
			);
			return;
		}
		await this.removeDirectory(relative);
	}

	private async removeDirectory(relative: string): Promise<void> {
		const entries = await this.run((session) =>
			session.list(this.config.share, this.remote(relative)),
		);
		for (const entry of entries) {
			if (entry.name === "." || entry.name === "..") continue;
			const child = relative ? `${relative}/${entry.name}` : entry.name;
			if (entry.isDirectory) {
				await this.removeDirectory(child);
			} else {
				await this.run((session) =>
					session.deleteFile(this.config.share, this.remote(child)),
				);
			}
		}
		await this.run((session) =>
			session.deleteDirectory(this.config.share, this.remote(relative)),
		);
	}

	rename(from: string, to: string): Promise<void> {
		return this.run(async (session) => {
			const target = this.remote(to);
			try {
				await session.stat(this.config.share, target);
				throw new StorageError(
					"Something with that name already exists.",
					"EXISTS",
					409,
				);
			} catch (error) {
				if (error instanceof StorageError) throw error;
				if (!(error instanceof SmbNotFoundError)) throw error;
			}
			await session.rename(this.config.share, this.remote(from), target);
		});
	}

	test(): Promise<void> {
		return this.run(async (session) => {
			await session.list(this.config.share, this.remote(""));
		}, 15_000);
	}
}
