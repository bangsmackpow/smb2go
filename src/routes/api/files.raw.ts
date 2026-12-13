import { Readable } from "node:stream";
import { createFileRoute } from "@tanstack/react-router";
import { logDownload, readFile, writeFile } from "#/server/files";
import {
	errorResponse,
	fileResponse,
	limitBytes,
	storageErrorResponse,
} from "#/server/http";
import { assertSameOrigin } from "#/server/request";
import { getSessionUser } from "#/server/sessions";

export const Route = createFileRoute("/api/files/raw")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const user = getSessionUser();
				if (!user) return errorResponse("Sign in to access this file.", 401);

				const url = new URL(request.url);
				const connectionId = url.searchParams.get("connection") ?? "";
				const path = url.searchParams.get("path") ?? "";
				const download = url.searchParams.get("download") === "1";

				if (!connectionId || !path)
					return errorResponse("A connection and path are required.", 400);

				try {
					const file = await readFile(connectionId, path);
					if (download) {
						logDownload({
							userId: user.id,
							connectionId,
							path: file.path,
							detail: `Downloaded ${file.name}`,
						});
					}
					return fileResponse(file.result.stream, {
						name: file.name,
						size: file.result.size,
						inline: !download,
					});
				} catch (error) {
					return storageErrorResponse(error);
				}
			},
			PUT: async ({ request }) => {
				const user = getSessionUser();
				if (!user) return errorResponse("Sign in to upload files.", 401);
				try {
					assertSameOrigin();
				} catch (error) {
					return errorResponse(
						error instanceof Error ? error.message : "Invalid origin.",
						403,
					);
				}

				const url = new URL(request.url);
				const connectionId = url.searchParams.get("connection") ?? "";
				const path = url.searchParams.get("path") ?? "";
				if (!connectionId || !path)
					return errorResponse("A connection and path are required.", 400);
				if (!request.body)
					return errorResponse("The upload body is empty.", 400);

				const limitMb = Number(process.env.SMB2GO_MAX_UPLOAD_MB ?? 4096);
				const length = Number(request.headers.get("content-length") ?? 0);
				if (
					Number.isFinite(length) &&
					length > 0 &&
					length > limitMb * 1024 * 1024
				) {
					return errorResponse(`Uploads are limited to ${limitMb} MB.`, 413);
				}

				try {
					const stream = Readable.fromWeb(
						request.body as Parameters<typeof Readable.fromWeb>[0],
					);
					const limited = limitBytes(stream, limitMb * 1024 * 1024);
					const result = await writeFile(connectionId, path, limited, user.id);
					return Response.json({ ok: true, ...result });
				} catch (error) {
					return storageErrorResponse(error);
				}
			},
		},
	},
});
