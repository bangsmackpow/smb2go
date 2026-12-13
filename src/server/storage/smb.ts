import type { Readable, Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { joinPath, toSmbPath } from "../paths";
import {
	type ReadResult,
	type SmbConfig,
	type StorageDriver,
	type StorageEntry,
	StorageError,
	toStorageError,
} from "./types";

interface SmbReaddirEntry {
	name: string;
	size?: number;
	mtime: Date;
	isDirectory(): boolean;
}

interface SmbStats {
	size?: number;
	mtime: Date;
	isDirectory(): boolean;
}

interface SmbStream extends Readable {
	fileSize?: number;
}

interface SmbClient {
	readdir(path: string, options: { stats: true }): Promise<SmbReaddirEntry[]>;
	stat(path: string): Promise<SmbStats>;
	createReadStream(path: string): Promise<SmbStream>;
	createWriteStream(path: string): Promise<Writable>;
	mkdir(path: string): Promise<void>;
	unlink(path: string): Promise<void>;
	rmdir(path: string): Promise<void>;
	rename(
		from: string,
		to: string,
		options?: { replace: boolean },
	): Promise<void>;
	disconnect(): void;
}

type SmbConstructor = new (options: {
	share: string;
	domain: string;
	username: string;
	password: string;
	port: number;
	autoCloseTimeout: number;
	packetConcurrency: number;
}) => SmbClient;

interface CachedClient {
	client: SmbClient;
	signature: string;
}

const clients = new Map<string, CachedClient>();

function signatureOf(config: SmbConfig): string {
	return [
		config.host,
		config.port,
		config.share,
		config.domain,
		config.username,
		config.password,
	].join("\u0000");
}

function sharePath(config: SmbConfig): string {
	return `\\\\${config.host}\\${config.share}`;
}

async function createClient(config: SmbConfig): Promise<SmbClient> {
	const module = (await import("@marsaud/smb2")) as unknown as {
		default: SmbConstructor;
	};
	return new module.default({
		share: sharePath(config),
		domain: config.domain,
		username: config.username,
		password: config.password,
		port: config.port,
		autoCloseTimeout: 120_000,
		packetConcurrency: 12,
	});
}

async function clientFor(config: SmbConfig): Promise<SmbClient> {
	const signature = signatureOf(config);
	const cached = clients.get(config.connectionId);
	if (cached && cached.signature === signature) return cached.client;
	if (cached) {
		try {
			cached.client.disconnect();
		} catch {
			// Ignore a failed cleanup.
		}
		clients.delete(config.connectionId);
	}
	const client = await createClient(config);
	clients.set(config.connectionId, { client, signature });
	return client;
}

export function evictSmbClient(connectionId: string) {
	const cached = clients.get(connectionId);
	if (!cached) return;
	try {
		cached.client.disconnect();
	} catch {
		// Ignore.
	}
	clients.delete(connectionId);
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
		return toSmbPath(joinPath(this.config.basePath, relative));
	}

	private async run<T>(
		operation: (client: SmbClient) => Promise<T>,
		timeoutMs = 20_000,
	): Promise<T> {
		try {
			const client = await withTimeout(
				clientFor(this.config),
				12_000,
				"Connecting to the SMB server timed out.",
			);
			return await withTimeout(
				operation(client),
				timeoutMs,
				"The SMB server timed out.",
			);
		} catch (error) {
			evictSmbClient(this.config.connectionId);
			throw toStorageError(error);
		}
	}

	list(relative: string): Promise<StorageEntry[]> {
		return this.run(async (client) => {
			const entries = await client.readdir(this.remote(relative), {
				stats: true,
			});
			return entries
				.filter((entry) => entry.name !== "." && entry.name !== "..")
				.map((entry) => ({
					name: entry.name,
					type: entry.isDirectory() ? ("dir" as const) : ("file" as const),
					size: entry.isDirectory() ? null : (entry.size ?? null),
					modifiedAt: entry.mtime ? new Date(entry.mtime).toISOString() : null,
				}));
		});
	}

	stat(relative: string): Promise<StorageEntry> {
		return this.run(async (client) => {
			const stats = await client.stat(this.remote(relative));
			const name = relative ? relative.split("/").pop() : this.config.share;
			return {
				name: name ?? "share",
				type: stats.isDirectory() ? ("dir" as const) : ("file" as const),
				size: stats.isDirectory() ? null : (stats.size ?? null),
				modifiedAt: stats.mtime ? new Date(stats.mtime).toISOString() : null,
			};
		});
	}

	read(relative: string): Promise<ReadResult> {
		return this.run(async (client) => {
			const path = this.remote(relative);
			const stats = await client.stat(path);
			if (stats.isDirectory()) {
				throw new StorageError(
					"Folders cannot be downloaded as a file.",
					"IS_DIRECTORY",
					400,
				);
			}
			const stream = await client.createReadStream(path);
			return {
				stream,
				size: stats.size ?? stream.fileSize ?? null,
			};
		});
	}

	write(relative: string, stream: Readable): Promise<void> {
		return this.run(async (client) => {
			const writable = await client.createWriteStream(this.remote(relative));
			await pipeline(stream, writable);
		}, 10 * 60_000);
	}

	mkdir(relative: string): Promise<void> {
		return this.run((client) => client.mkdir(this.remote(relative)));
	}

	async remove(relative: string, isDirectory: boolean): Promise<void> {
		if (!isDirectory) {
			await this.run((client) => client.unlink(this.remote(relative)));
			return;
		}
		await this.removeDirectory(relative);
	}

	private async removeDirectory(relative: string): Promise<void> {
		// SMB rmdir only removes empty folders, so walk the tree first.
		const entries = await this.run(async (client) => {
			return client.readdir(this.remote(relative), { stats: true });
		});
		for (const entry of entries) {
			if (entry.name === "." || entry.name === "..") continue;
			const child = relative ? `${relative}/${entry.name}` : entry.name;
			if (entry.isDirectory()) {
				await this.removeDirectory(child);
			} else {
				await this.run((client) => client.unlink(this.remote(child)));
			}
		}
		await this.run((client) => client.rmdir(this.remote(relative)));
	}

	rename(from: string, to: string): Promise<void> {
		return this.run((client) =>
			client.rename(this.remote(from), this.remote(to), { replace: false }),
		);
	}

	test(): Promise<void> {
		return this.run(async (client) => {
			await client.readdir(this.remote(""), { stats: true });
		}, 12_000);
	}
}
