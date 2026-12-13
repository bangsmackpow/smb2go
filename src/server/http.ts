import type { Readable } from "node:stream";
import { Readable as NodeReadable, Transform } from "node:stream";
import { contentDisposition, mimeTypeOf, previewKindOf } from "#/lib/files";
import { StorageError, toStorageError } from "./storage";

export function errorResponse(message: string, status = 400): Response {
	return new Response(JSON.stringify({ error: message }), {
		status,
		headers: { "Content-Type": "application/json; charset=utf-8" },
	});
}

export function storageErrorResponse(error: unknown): Response {
	const mapped = toStorageError(error);
	return errorResponse(mapped.message, mapped.status || 400);
}

export function fileResponse(
	stream: Readable,
	options: {
		name: string;
		size: number | null;
		inline: boolean;
		forceText?: boolean;
	},
): Response {
	const kind = previewKindOf(options.name);
	const contentType =
		options.forceText || (options.inline && kind === "text")
			? "text/plain; charset=utf-8"
			: mimeTypeOf(options.name);

	const headers = new Headers({
		"Content-Type": contentType,
		"Content-Disposition": contentDisposition(options.name, options.inline),
		"Cache-Control": "private, no-store",
		"X-Content-Type-Options": "nosniff",
	});

	if (options.inline && kind !== "pdf") {
		// Untrusted files must not run scripts on the app's origin.
		headers.set(
			"Content-Security-Policy",
			"sandbox; default-src 'none'; img-src 'self' data:; media-src 'self';",
		);
	}
	if (options.size !== null && options.size >= 0) {
		headers.set("Content-Length", String(options.size));
	}

	const body = NodeReadable.toWeb(
		stream,
	) as unknown as ReadableStream<Uint8Array>;
	return new Response(body, { status: 200, headers });
}

export function isStorageError(error: unknown): error is StorageError {
	return error instanceof StorageError;
}

export function limitBytes(stream: Readable, maxBytes: number): Readable {
	let total = 0;
	const limiter = new Transform({
		transform(chunk: Buffer, _encoding, callback) {
			total += chunk.length;
			if (total > maxBytes) {
				callback(
					new StorageError(
						"The upload exceeds the configured size limit.",
						"TOO_LARGE",
						413,
					),
				);
				return;
			}
			callback(null, chunk);
		},
	});
	return stream.pipe(limiter);
}
