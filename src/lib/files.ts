export type PreviewKind = "image" | "text" | "pdf" | "audio" | "video" | "none";

export type FileCategory =
	| "image"
	| "pdf"
	| "document"
	| "spreadsheet"
	| "code"
	| "archive"
	| "audio"
	| "video"
	| "text"
	| "file";

const MIME_TYPES: Record<string, string> = {
	txt: "text/plain; charset=utf-8",
	md: "text/markdown; charset=utf-8",
	markdown: "text/markdown; charset=utf-8",
	csv: "text/csv; charset=utf-8",
	tsv: "text/tab-separated-values; charset=utf-8",
	json: "application/json; charset=utf-8",
	xml: "application/xml; charset=utf-8",
	yml: "text/yaml; charset=utf-8",
	yaml: "text/yaml; charset=utf-8",
	html: "text/html; charset=utf-8",
	htm: "text/html; charset=utf-8",
	css: "text/css; charset=utf-8",
	js: "text/javascript; charset=utf-8",
	mjs: "text/javascript; charset=utf-8",
	ts: "text/typescript; charset=utf-8",
	tsx: "text/typescript; charset=utf-8",
	jsx: "text/javascript; charset=utf-8",
	sh: "text/x-shellscript; charset=utf-8",
	py: "text/x-python; charset=utf-8",
	go: "text/x-go; charset=utf-8",
	rs: "text/x-rust; charset=utf-8",
	sql: "text/plain; charset=utf-8",
	log: "text/plain; charset=utf-8",
	ini: "text/plain; charset=utf-8",
	conf: "text/plain; charset=utf-8",
	pdf: "application/pdf",
	png: "image/png",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	gif: "image/gif",
	webp: "image/webp",
	avif: "image/avif",
	svg: "image/svg+xml",
	bmp: "image/bmp",
	ico: "image/x-icon",
	mp3: "audio/mpeg",
	wav: "audio/wav",
	ogg: "audio/ogg",
	m4a: "audio/mp4",
	flac: "audio/flac",
	mp4: "video/mp4",
	webm: "video/webm",
	mov: "video/quicktime",
	mkv: "video/x-matroska",
	zip: "application/zip",
	gz: "application/gzip",
	tar: "application/x-tar",
	"7z": "application/x-7z-compressed",
	doc: "application/msword",
	docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	xls: "application/vnd.ms-excel",
	xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	ppt: "application/vnd.ms-powerpoint",
	pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

const TEXT_EXTENSIONS = new Set([
	"txt",
	"md",
	"markdown",
	"csv",
	"tsv",
	"json",
	"xml",
	"yml",
	"yaml",
	"html",
	"htm",
	"css",
	"js",
	"mjs",
	"ts",
	"tsx",
	"jsx",
	"sh",
	"py",
	"go",
	"rs",
	"sql",
	"log",
	"ini",
	"conf",
	"env",
	"gitignore",
	"toml",
	"lock",
]);

const IMAGE_EXTENSIONS = new Set([
	"png",
	"jpg",
	"jpeg",
	"gif",
	"webp",
	"avif",
	"svg",
	"bmp",
]);
const AUDIO_EXTENSIONS = new Set(["mp3", "wav", "ogg", "m4a", "flac"]);
const VIDEO_EXTENSIONS = new Set(["mp4", "webm", "mov", "mkv"]);

export function extensionOf(name: string): string {
	const base = name.toLowerCase();
	const dot = base.lastIndexOf(".");
	if (dot <= 0) return "";
	return base.slice(dot + 1);
}

export function mimeTypeOf(name: string): string {
	return MIME_TYPES[extensionOf(name)] ?? "application/octet-stream";
}

export function previewKindOf(name: string): PreviewKind {
	const ext = extensionOf(name);
	if (IMAGE_EXTENSIONS.has(ext)) return "image";
	if (ext === "pdf") return "pdf";
	if (AUDIO_EXTENSIONS.has(ext)) return "audio";
	if (VIDEO_EXTENSIONS.has(ext)) return "video";
	if (TEXT_EXTENSIONS.has(ext)) return "text";
	return "none";
}

export function categoryOf(name: string): FileCategory {
	const ext = extensionOf(name);
	if (IMAGE_EXTENSIONS.has(ext)) return "image";
	if (ext === "pdf") return "pdf";
	if (["doc", "docx", "rtf", "odt", "pages"].includes(ext)) return "document";
	if (["xls", "xlsx", "csv", "tsv", "ods", "numbers"].includes(ext))
		return "spreadsheet";
	if (
		[
			"js",
			"ts",
			"tsx",
			"jsx",
			"html",
			"css",
			"json",
			"py",
			"go",
			"rs",
			"sh",
			"sql",
			"yml",
			"yaml",
			"toml",
			"xml",
		].includes(ext)
	) {
		return "code";
	}
	if (["zip", "gz", "tar", "7z", "rar", "bz2", "xz"].includes(ext))
		return "archive";
	if (AUDIO_EXTENSIONS.has(ext)) return "audio";
	if (VIDEO_EXTENSIONS.has(ext)) return "video";
	if (TEXT_EXTENSIONS.has(ext)) return "text";
	return "file";
}

export function isTextPreview(name: string) {
	return previewKindOf(name) === "text";
}

export function contentDisposition(name: string, inline: boolean): string {
	const fallback = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
	const encoded = encodeURIComponent(name).replace(
		/['()*]/g,
		(c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
	);
	return `${inline ? "inline" : "attachment"}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
