import { createReadStream, createWriteStream, type Dirent } from "node:fs";
import {
	access,
	lstat,
	mkdir,
	readdir,
	realpath,
	rename,
	rm,
	stat,
} from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { normalizePath } from "../paths";
import {
	type ReadResult,
	type StorageDriver,
	type StorageEntry,
	StorageError,
} from "./types";

export class LocalDriver implements StorageDriver {
	private readonly root: string;
	private realRoot: string | null = null;

	constructor(root: string) {
		this.root = path.resolve(root);
	}

	private async rootPath(): Promise<string> {
		if (!this.realRoot) {
			try {
				this.realRoot = await realpath(this.root);
			} catch {
				throw new StorageError(
					`The local folder ${this.root} does not exist. Create it or update the connection.`,
					"NOT_FOUND",
					404,
				);
			}
		}
		return this.realRoot;
	}

	private async resolve(relative: string): Promise<string> {
		const root = await this.rootPath();
		const normalized = normalizePath(relative);
		const target = path.resolve(root, ...normalized.split("/").filter(Boolean));
		const relativeCheck = path.relative(root, target);
		if (relativeCheck.startsWith("..") || path.isAbsolute(relativeCheck)) {
			throw new StorageError(
				"Paths cannot leave the shared folder.",
				"INVALID_PATH",
				400,
			);
		}
		return target;
	}

	private async assertRealInside(target: string) {
		const root = await this.rootPath();
		let probe = target;
		for (;;) {
			try {
				const resolved = await realpath(probe);
				const relative = path.relative(root, resolved);
				if (relative.startsWith("..") || path.isAbsolute(relative)) {
					throw new StorageError(
						"Paths cannot leave the shared folder.",
						"INVALID_PATH",
						400,
					);
				}
				return;
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
				const parent = path.dirname(probe);
				if (parent === probe) return;
				probe = parent;
			}
		}
	}

	async list(relative: string): Promise<StorageEntry[]> {
		const target = await this.resolve(relative);
		await this.assertRealInside(target);
		let entries: Dirent<string>[];
		try {
			entries = await readdir(target, {
				withFileTypes: true,
				encoding: "utf8",
			});
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === "ENOTDIR") {
				throw new StorageError(
					"That path is a file, not a folder.",
					"NOT_A_DIRECTORY",
					400,
				);
			}
			throw error;
		}

		const results: StorageEntry[] = [];
		for (const entry of entries) {
			if (entry.name === "." || entry.name === "..") continue;
			try {
				const info = entry.isSymbolicLink()
					? await lstat(path.join(target, entry.name))
					: await stat(path.join(target, entry.name));
				const isDir = entry.isDirectory();
				results.push({
					name: entry.name,
					type: isDir ? "dir" : "file",
					size: isDir ? null : info.size,
					modifiedAt: info.mtime.toISOString(),
				});
			} catch {
				// Skip entries that disappear or cannot be read.
			}
		}
		return results;
	}

	async stat(relative: string): Promise<StorageEntry> {
		const target = await this.resolve(relative);
		await this.assertRealInside(target);
		const info = await stat(target);
		return {
			name: path.basename(target) || path.basename(this.root),
			type: info.isDirectory() ? "dir" : "file",
			size: info.isDirectory() ? null : info.size,
			modifiedAt: info.mtime.toISOString(),
		};
	}

	async read(relative: string): Promise<ReadResult> {
		const target = await this.resolve(relative);
		await this.assertRealInside(target);
		const info = await stat(target);
		if (info.isDirectory()) {
			throw new StorageError(
				"Folders cannot be downloaded as a file.",
				"IS_DIRECTORY",
				400,
			);
		}
		return {
			stream: createReadStream(target),
			size: info.size,
		};
	}

	async write(relative: string, stream: NodeJS.ReadableStream): Promise<void> {
		const target = await this.resolve(relative);
		await this.assertRealInside(target);
		await pipeline(stream, createWriteStream(target, { flags: "w" }));
	}

	async mkdir(relative: string): Promise<void> {
		const target = await this.resolve(relative);
		await this.assertRealInside(target);
		try {
			await mkdir(target, { recursive: false });
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === "EEXIST") {
				throw new StorageError(
					"A folder with that name already exists.",
					"EXISTS",
					409,
				);
			}
			throw error;
		}
	}

	async remove(relative: string, isDirectory: boolean): Promise<void> {
		const target = await this.resolve(relative);
		await this.assertRealInside(target);
		await rm(target, { recursive: isDirectory, force: false });
	}

	async rename(from: string, to: string): Promise<void> {
		const source = await this.resolve(from);
		const target = await this.resolve(to);
		await this.assertRealInside(source);
		await this.assertRealInside(target);
		try {
			await access(target);
			throw new StorageError(
				"Something with that name already exists.",
				"EXISTS",
				409,
			);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
		}
		await rename(source, target);
	}

	async test(): Promise<void> {
		const root = await this.rootPath();
		await access(root);
		await readdir(root);
	}
}
