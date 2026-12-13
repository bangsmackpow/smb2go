import type { Readable } from "node:stream";
import type { ConnectionRow } from "../db";

export interface StorageEntry {
	name: string;
	type: "file" | "dir";
	size: number | null;
	modifiedAt: string | null;
}

export interface ReadResult {
	stream: Readable;
	size: number | null;
}

export interface StorageDriver {
	list(path: string): Promise<StorageEntry[]>;
	stat(path: string): Promise<StorageEntry>;
	read(path: string): Promise<ReadResult>;
	write(path: string, stream: Readable): Promise<void>;
	mkdir(path: string): Promise<void>;
	remove(path: string, isDirectory: boolean): Promise<void>;
	rename(from: string, to: string): Promise<void>;
	test(): Promise<void>;
}

export class StorageError extends Error {
	readonly code: string;
	readonly status: number;

	constructor(message: string, code = "STORAGE_ERROR", status = 400) {
		super(message);
		this.name = "StorageError";
		this.code = code;
		this.status = status;
	}
}

export function errorMessage(error: unknown): string {
	if (error instanceof StorageError) return error.message;
	if (error instanceof Error) return error.message;
	return "The storage request failed.";
}

interface RawSmbError {
	code?: string;
	message?: string;
	errno?: number | string;
}

export function toStorageError(error: unknown): StorageError {
	if (error instanceof StorageError) return error;
	const raw = error as RawSmbError & { name?: string };
	const code = String(raw?.code ?? "");
	const message = String(raw?.message ?? "");
	const name = String(raw?.name ?? "");

	if (name === "SmbAuthError") {
		return new StorageError(
			"The server rejected these credentials. Check the username, domain, and password.",
			"AUTH_FAILED",
			502,
		);
	}
	if (name === "SmbNotFoundError" || name === "SmbNotADirectoryError") {
		return new StorageError(
			"That share or path could not be found.",
			"NOT_FOUND",
			404,
		);
	}
	if (name === "SmbAccessDeniedError") {
		return new StorageError(
			"The service account does not have permission for that action.",
			"FORBIDDEN",
			403,
		);
	}
	if (name === "SmbAlreadyExistsError") {
		return new StorageError(
			"Something with that name already exists.",
			"EXISTS",
			409,
		);
	}
	if (name === "SmbDirectoryNotEmptyError") {
		return new StorageError("That folder is not empty.", "NOT_EMPTY", 409);
	}
	if (name === "SmbTimeoutError") {
		return new StorageError("The SMB server timed out.", "TIMEOUT", 504);
	}
	if (name === "SmbConnectionError") {
		return new StorageError(
			"The storage host did not respond. Check routing and the firewall.",
			"UNREACHABLE",
			504,
		);
	}
	if (name === "SmbIsADirectoryError") {
		return new StorageError(
			"That path is a folder, not a file.",
			"IS_DIRECTORY",
			400,
		);
	}
	if (name === "SmbEncryptionRequiredError") {
		return new StorageError(
			"The SMB server requires encrypted connections, which this deployment could not negotiate.",
			"ENCRYPTION_REQUIRED",
			502,
		);
	}

	if (code === "STATUS_LOGON_FAILURE" || code === "STATUS_ACCOUNT_DISABLED") {
		return new StorageError(
			"The server rejected these credentials. Check the username, domain, and password.",
			"AUTH_FAILED",
			502,
		);
	}
	if (
		code === "STATUS_BAD_NETWORK_NAME" ||
		code === "ENOENT" ||
		code === "STATUS_OBJECT_NAME_NOT_FOUND"
	) {
		return new StorageError(
			"That share or path could not be found.",
			"NOT_FOUND",
			404,
		);
	}
	if (code === "ECONNREFUSED") {
		return new StorageError(
			"The server refused the connection. Check the host and port.",
			"REFUSED",
			502,
		);
	}
	if (
		code === "ETIMEDOUT" ||
		code === "EHOSTUNREACH" ||
		code === "ENETUNREACH"
	) {
		return new StorageError(
			"The storage host did not respond. Check routing and the firewall.",
			"UNREACHABLE",
			504,
		);
	}
	if (
		code === "EACCES" ||
		code === "EPERM" ||
		code === "STATUS_ACCESS_DENIED"
	) {
		return new StorageError(
			"The service account does not have permission for that action.",
			"FORBIDDEN",
			403,
		);
	}
	if (code === "EEXIST" || code === "STATUS_OBJECT_NAME_COLLISION") {
		return new StorageError(
			"Something with that name already exists.",
			"EXISTS",
			409,
		);
	}
	if (message.includes("Not connected") || code === "ECONNRESET") {
		return new StorageError(
			"The SMB session dropped. Try again.",
			"DISCONNECTED",
			502,
		);
	}
	if (code === "ENOTEMPTY" || code === "STATUS_DIRECTORY_NOT_EMPTY") {
		return new StorageError("That folder is not empty.", "NOT_EMPTY", 409);
	}
	return new StorageError(
		message || "The storage request failed.",
		code || "STORAGE_ERROR",
		400,
	);
}

export function connectionToSmbConfig(
	connection: ConnectionRow,
	password: string,
) {
	return {
		host: connection.host ?? "",
		port: connection.port ?? 445,
		share: connection.share ?? "",
		basePath: connection.base_path ?? "",
		domain: connection.domain ?? "",
		username: connection.username ?? "",
		password,
		connectionId: connection.id,
	};
}

export type SmbConfig = ReturnType<typeof connectionToSmbConfig>;
