import type { BadgeTone } from "./badge";
import type { ConnectionStatus, ShareStatus } from "./types";

export function connectionStatusMeta(status: ConnectionStatus): {
	label: string;
	tone: BadgeTone;
} {
	if (status === "online") return { label: "Online", tone: "success" };
	if (status === "offline") return { label: "Unreachable", tone: "danger" };
	return { label: "Not tested", tone: "neutral" };
}

export function shareStatusMeta(status: ShareStatus): {
	label: string;
	tone: BadgeTone;
} {
	if (status === "active") return { label: "Active", tone: "success" };
	if (status === "expired") return { label: "Expired", tone: "warning" };
	if (status === "exhausted")
		return { label: "Limit reached", tone: "warning" };
	return { label: "Revoked", tone: "neutral" };
}

export function activityMeta(action: string): {
	label: string;
	tone: BadgeTone;
	group: ActivityGroup;
} {
	switch (action) {
		case "sign_in":
			return { label: "Signed in", tone: "neutral", group: "signins" };
		case "sign_out":
			return { label: "Signed out", tone: "neutral", group: "signins" };
		case "setup":
			return { label: "Setup", tone: "teal", group: "settings" };
		case "file.upload":
			return { label: "Upload", tone: "info", group: "files" };
		case "file.download":
			return { label: "Download", tone: "neutral", group: "files" };
		case "file.delete":
			return { label: "Delete", tone: "danger", group: "files" };
		case "file.rename":
			return { label: "Rename", tone: "neutral", group: "files" };
		case "folder.create":
			return { label: "Folder", tone: "neutral", group: "files" };
		case "share.create":
			return { label: "Link created", tone: "teal", group: "shares" };
		case "share.revoke":
			return { label: "Link revoked", tone: "warning", group: "shares" };
		case "share.download":
			return { label: "Link download", tone: "info", group: "shares" };
		case "connection.create":
			return { label: "Connection added", tone: "teal", group: "connections" };
		case "connection.update":
			return {
				label: "Connection updated",
				tone: "neutral",
				group: "connections",
			};
		case "connection.delete":
			return {
				label: "Connection removed",
				tone: "danger",
				group: "connections",
			};
		case "connection.test":
			return {
				label: "Connection test",
				tone: "neutral",
				group: "connections",
			};
		case "settings.update":
			return { label: "Settings", tone: "neutral", group: "settings" };
		default:
			return { label: action, tone: "neutral", group: "settings" };
	}
}

export type ActivityGroup =
	| "files"
	| "shares"
	| "connections"
	| "signins"
	| "settings";

export function shareExpiryLabel(expiresAt: string | null): string {
	if (!expiresAt) return "Never expires";
	return new Date(expiresAt).toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
		timeZone: "UTC",
	});
}

export function connectionTarget(connection: {
	driver: "smb" | "local";
	host: string | null;
	share: string | null;
	basePath?: string;
	rootPath: string | null;
}): string {
	if (connection.driver === "smb") {
		const base = connection.basePath
			? `\\${connection.basePath.replaceAll("/", "\\")}`
			: "";
		return `\\\\${connection.host}\\${connection.share}${base}`;
	}
	const leaf = connection.rootPath?.split(/[\\/]/).filter(Boolean).pop();
	return leaf ? `Local folder · ${leaf}` : "Local folder";
}
