export type DriverKind = "smb" | "local";

export type ConnectionStatus = "online" | "offline" | "unknown";

export type FileKind = "file" | "dir";

export interface CurrentUser {
	id: string;
	email: string;
	name: string;
	role: "admin" | "member";
	twoFactorEnabled: boolean;
}

export interface TransportInfo {
	secure: boolean;
	protocol: string;
	httpVersion: string;
	h2: boolean;
	quicReady: boolean;
	quicProxy: string | null;
	publicUrl: string | null;
	host: string | null;
	trustProxy: boolean;
}

export interface AuthState {
	user: CurrentUser | null;
	needsSetup: boolean;
	transport: TransportInfo;
	demoEnabled: boolean;
	version: string;
}

export interface ConnectionSummary {
	id: string;
	name: string;
	driver: DriverKind;
	host: string | null;
	port: number | null;
	share: string | null;
	basePath: string;
	domain: string | null;
	username: string | null;
	rootPath: string | null;
	enabled: boolean;
	status: ConnectionStatus;
	lastCheckedAt: string | null;
	lastError: string | null;
	createdAt: string;
}

export interface ConnectionInput {
	id?: string;
	name: string;
	driver: DriverKind;
	host?: string;
	port?: number;
	share?: string;
	basePath?: string;
	domain?: string;
	username?: string;
	password?: string;
	rootPath?: string;
}

export interface FileEntry {
	name: string;
	path: string;
	type: FileKind;
	size: number | null;
	modifiedAt: string | null;
}

export interface FileListing {
	connection: ConnectionSummary;
	path: string;
	entries: FileEntry[];
}

export type ShareStatus = "active" | "expired" | "exhausted" | "revoked";

export interface ShareSummary {
	id: string;
	token: string;
	name: string;
	path: string;
	kind: FileKind;
	connectionId: string;
	connectionName: string;
	hasPassword: boolean;
	expiresAt: string | null;
	maxDownloads: number | null;
	downloadCount: number;
	revokedAt: string | null;
	createdAt: string;
	status: ShareStatus;
}

export type ActivityAction =
	| "sign_in"
	| "sign_out"
	| "setup"
	| "file.upload"
	| "file.download"
	| "file.delete"
	| "file.rename"
	| "folder.create"
	| "share.create"
	| "share.revoke"
	| "share.download"
	| "connection.create"
	| "connection.update"
	| "connection.delete"
	| "connection.test"
	| "settings.update";

export interface ActivityItem {
	id: string;
	action: ActivityAction | string;
	detail: string | null;
	connectionId: string | null;
	connectionName: string | null;
	path: string | null;
	userEmail: string | null;
	createdAt: string;
}

export interface DashboardData {
	connections: ConnectionSummary[];
	onlineCount: number;
	activeShares: number;
	downloads: number;
	recentActivity: ActivityItem[];
	transport: TransportInfo;
	storageConnections: number;
}

export interface PublicShareInfo {
	token: string;
	name: string;
	path: string;
	kind: FileKind;
	size: number | null;
	modifiedAt: string | null;
	connectionName: string;
	hasPassword: boolean;
	expiresAt: string | null;
	downloadCount: number;
	maxDownloads: number | null;
}

export interface PublicShareView {
	locked: boolean;
	error:
		| "not_found"
		| "expired"
		| "revoked"
		| "exhausted"
		| "connection_offline"
		| null;
	share: PublicShareInfo | null;
	path: string;
	entries: FileEntry[];
	breadcrumbs: { name: string; path: string }[];
	retryAfterSeconds: number;
}

export interface ConnectionTestResult {
	ok: boolean;
	latencyMs: number;
	message: string;
}
