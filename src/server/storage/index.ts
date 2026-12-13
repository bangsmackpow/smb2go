import path from "node:path";
import { getDataDir } from "../config";
import { decryptSecret } from "../crypto";
import type { ConnectionRow } from "../db";
import { LocalDriver } from "./local";
import { SmbDriver } from "./smb";
import {
	connectionToSmbConfig,
	type StorageDriver,
	StorageError,
} from "./types";

export { evictSmbClient } from "./smb";
export * from "./types";

export function driverFor(connection: ConnectionRow): StorageDriver {
	if (!connection.enabled) {
		throw new StorageError("This connection is disabled.", "DISABLED", 409);
	}

	if (connection.driver === "local") {
		const root = connection.root_path || path.join(getDataDir(), "demo");
		return new LocalDriver(root);
	}

	if (!connection.host || !connection.share) {
		throw new StorageError(
			"This connection is missing a host or share name. Edit it and try again.",
			"INCOMPLETE",
			400,
		);
	}

	let password = "";
	if (connection.password_enc) {
		password = decryptSecret(connection.password_enc);
	}

	return new SmbDriver(connectionToSmbConfig(connection, password));
}
