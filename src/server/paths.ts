export class PathError extends Error {
	readonly code = "INVALID_PATH";
	constructor(message: string) {
		super(message);
		this.name = "PathError";
	}
}

const MAX_PATH_LENGTH = 2048;
const MAX_SEGMENT_LENGTH = 255;

/**
 * Normalize a user-supplied SMB path to a slash-separated, root-relative path.
 * The connection root is represented by the empty string.
 */
export function normalizePath(input: string | null | undefined): string {
	if (!input) return "";
	const raw = String(input).replace(/\\/g, "/").trim();
	if (raw.length > MAX_PATH_LENGTH) {
		throw new PathError("That path is too long.");
	}
	if (raw.includes("\0")) {
		throw new PathError("That path contains an invalid character.");
	}
	const segments: string[] = [];
	for (const segment of raw.split("/")) {
		if (segment === "" || segment === ".") continue;
		if (segment === "..") {
			throw new PathError("Paths cannot leave the shared folder.");
		}
		if (segment.length > MAX_SEGMENT_LENGTH) {
			throw new PathError("A folder name in that path is too long.");
		}
		if (hasControlCharacters(segment)) {
			throw new PathError("That path contains an invalid character.");
		}
		segments.push(segment);
	}
	return segments.join("/");
}

export function assertEntryName(input: string): string {
	const name = String(input ?? "").trim();
	if (!name) throw new PathError("Enter a name.");
	if (name === "." || name === "..")
		throw new PathError("That name is not allowed.");
	if (name.length > MAX_SEGMENT_LENGTH)
		throw new PathError("That name is too long.");
	if (name.includes("/") || name.includes("\\") || hasControlCharacters(name)) {
		throw new PathError("Names cannot contain slashes or control characters.");
	}
	if (/[ .]$/.test(name)) {
		throw new PathError("Names cannot end with a space or a period.");
	}
	return name;
}

export function joinPath(base: string, name: string): string {
	const normalizedBase = normalizePath(base);
	const normalizedName = normalizePath(name);
	if (!normalizedBase) return normalizedName;
	if (!normalizedName) return normalizedBase;
	return `${normalizedBase}/${normalizedName}`;
}

export function parentOf(path: string): string {
	const normalized = normalizePath(path);
	const index = normalized.lastIndexOf("/");
	if (index === -1) return "";
	return normalized.slice(0, index);
}

export function baseNameOf(path: string): string {
	const normalized = normalizePath(path);
	const index = normalized.lastIndexOf("/");
	return index === -1 ? normalized : normalized.slice(index + 1);
}

export function displayPath(path: string): string {
	const normalized = normalizePath(path);
	return normalized ? `/${normalized}` : "/";
}

export function toSmbPath(path: string): string {
	return normalizePath(path).split("/").join("\\");
}

export function isSameOrInside(parent: string, candidate: string): boolean {
	const normalizedParent = normalizePath(parent);
	const normalizedCandidate = normalizePath(candidate);
	if (normalizedParent === normalizedCandidate) return true;
	if (!normalizedParent) return true;
	return normalizedCandidate.startsWith(`${normalizedParent}/`);
}

export function pathSegments(path: string): { name: string; path: string }[] {
	const normalized = normalizePath(path);
	if (!normalized) return [];
	const parts = normalized.split("/");
	return parts.map((name, index) => ({
		name,
		path: parts.slice(0, index + 1).join("/"),
	}));
}

function hasControlCharacters(value: string): boolean {
	for (const char of value) {
		const code = char.codePointAt(0) ?? 0;
		if (code < 0x20 || code === 0x7f) return true;
	}
	return false;
}
