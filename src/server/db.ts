import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { getDataDir, isDemoEnabled } from "./config";
import { logSetupTokenIfNeeded } from "./setup-token";

export interface UserRow {
	id: string;
	email: string;
	name: string;
	password_hash: string;
	role: "admin" | "member";
	created_at: string;
	last_login_at: string | null;
	totp_secret_enc: string | null;
	totp_enabled: number;
	totp_recovery_codes: string | null;
	totp_last_step: number | null;
}

export interface SessionRow {
	id: string;
	user_id: string;
	token_hash: string;
	created_at: string;
	expires_at: string;
	last_seen_at: string | null;
	ip: string | null;
	user_agent: string | null;
}

export interface ConnectionRow {
	id: string;
	name: string;
	driver: "smb" | "local";
	host: string | null;
	port: number | null;
	share: string | null;
	base_path: string;
	domain: string | null;
	username: string | null;
	password_enc: string | null;
	root_path: string | null;
	enabled: number;
	last_status: "online" | "offline" | "unknown";
	last_checked_at: string | null;
	last_error: string | null;
	created_at: string;
	created_by: string | null;
}

export interface ShareRow {
	id: string;
	token: string;
	connection_id: string;
	path: string;
	name: string;
	kind: "file" | "dir";
	created_by: string | null;
	password_hash: string | null;
	expires_at: string | null;
	max_downloads: number | null;
	download_count: number;
	revoked_at: string | null;
	created_at: string;
}

export interface ShareGrantRow {
	id: string;
	share_id: string;
	token_hash: string;
	expires_at: string;
	created_at: string;
}

export interface ActivityRow {
	id: string;
	user_id: string | null;
	action: string;
	detail: string | null;
	connection_id: string | null;
	path: string | null;
	ip: string | null;
	created_at: string;
}

const globalForDb = globalThis as unknown as {
	__smb2goDb?: DatabaseSync;
	__smb2goDbDir?: string;
};

function schema(): string {
	return `
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      created_at TEXT NOT NULL,
      last_login_at TEXT,
      totp_secret_enc TEXT,
      totp_enabled INTEGER NOT NULL DEFAULT 0,
      totp_recovery_codes TEXT,
      totp_last_step INTEGER
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      last_seen_at TEXT,
      ip TEXT,
      user_agent TEXT
    );
    CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      driver TEXT NOT NULL DEFAULT 'smb',
      host TEXT,
      port INTEGER,
      share TEXT,
      base_path TEXT NOT NULL DEFAULT '',
      domain TEXT,
      username TEXT,
      password_enc TEXT,
      root_path TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      last_status TEXT NOT NULL DEFAULT 'unknown',
      last_checked_at TEXT,
      last_error TEXT,
      created_at TEXT NOT NULL,
      created_by TEXT
    );

    CREATE TABLE IF NOT EXISTS shares (
      id TEXT PRIMARY KEY,
      token TEXT NOT NULL UNIQUE,
      connection_id TEXT NOT NULL REFERENCES connections(id) ON DELETE CASCADE,
      path TEXT NOT NULL,
      name TEXT NOT NULL,
      kind TEXT NOT NULL,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      password_hash TEXT,
      expires_at TEXT,
      max_downloads INTEGER,
      download_count INTEGER NOT NULL DEFAULT 0,
      revoked_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS shares_connection_idx ON shares(connection_id);
    CREATE INDEX IF NOT EXISTS shares_token_idx ON shares(token);

    CREATE TABLE IF NOT EXISTS share_grants (
      id TEXT PRIMARY KEY,
      share_id TEXT NOT NULL REFERENCES shares(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS share_grants_share_idx ON share_grants(share_id);

    CREATE TABLE IF NOT EXISTS activity (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      detail TEXT,
      connection_id TEXT,
      path TEXT,
      ip TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS activity_created_idx ON activity(created_at);
    CREATE INDEX IF NOT EXISTS activity_connection_idx ON activity(connection_id);

    CREATE TABLE IF NOT EXISTS login_challenges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS login_challenges_expiry_idx ON login_challenges(expires_at);

    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0,
      reset_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS rate_limits_reset_idx ON rate_limits(reset_at);
  `;
}

export function getDb(): DatabaseSync {
	const dataDir = getDataDir();
	if (globalForDb.__smb2goDb && globalForDb.__smb2goDbDir === dataDir) {
		return globalForDb.__smb2goDb;
	}

	mkdirSync(dataDir, { recursive: true });
	const db = new DatabaseSync(path.join(dataDir, "smb2go.db"));
	db.exec(schema());

	migrate(db);

	if (isDemoEnabled()) {
		seedDemoConnection(db, dataDir);
	}

	const userCountRow = db
		.prepare("SELECT COUNT(*) AS count FROM users")
		.get() as { count: number } | undefined;
	logSetupTokenIfNeeded(Number(userCountRow?.count ?? 0) > 0);

	globalForDb.__smb2goDb = db;
	globalForDb.__smb2goDbDir = dataDir;
	return db;
}

function migrate(db: DatabaseSync) {
	const versionRow = db.prepare("PRAGMA user_version").get() as
		| { user_version?: number }
		| undefined;
	const version = Number(versionRow?.user_version ?? 0);

	if (version < 2) {
		const columns = db.prepare("PRAGMA table_info(sessions)").all() as {
			name: string;
		}[];
		if (!columns.some((column) => column.name === "last_seen_at")) {
			db.exec("ALTER TABLE sessions ADD COLUMN last_seen_at TEXT");
		}
		db.exec(
			"UPDATE sessions SET last_seen_at = created_at WHERE last_seen_at IS NULL",
		);
		db.exec("PRAGMA user_version = 2");
	}

	if (version < 3) {
		const columns = db.prepare("PRAGMA table_info(users)").all() as {
			name: string;
		}[];
		const addColumn = (name: string, definition: string) => {
			if (!columns.some((column) => column.name === name)) {
				db.exec(`ALTER TABLE users ADD COLUMN ${name} ${definition}`);
			}
		};
		addColumn("totp_secret_enc", "TEXT");
		addColumn("totp_enabled", "INTEGER NOT NULL DEFAULT 0");
		addColumn("totp_recovery_codes", "TEXT");
		addColumn("totp_last_step", "INTEGER");
		db.exec("PRAGMA user_version = 3");
	}
}

function seedDemoConnection(db: DatabaseSync, dataDir: string) {
	const now = new Date().toISOString();
	db.prepare(
		`INSERT OR IGNORE INTO connections
      (id, name, driver, base_path, root_path, enabled, last_status, last_checked_at, created_at)
     VALUES (?, ?, 'local', '', ?, 1, 'online', ?, ?)`,
	).run("demo", "Demo library", path.join(dataDir, "demo"), now, now);
}

export function nowIso(): string {
	return new Date().toISOString();
}

export function boolFromDb(value: number | null | undefined): boolean {
	return Number(value ?? 0) === 1;
}
