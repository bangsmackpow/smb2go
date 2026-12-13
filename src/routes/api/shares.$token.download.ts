import { createFileRoute } from "@tanstack/react-router";
import { getConnectionRow } from "#/server/connections";
import {
	errorResponse,
	fileResponse,
	isStorageError,
	storageErrorResponse,
} from "#/server/http";
import {
	authorizeShareDownload,
	incrementShareDownload,
} from "#/server/shares";
import { driverFor } from "#/server/storage";

export const Route = createFileRoute("/api/shares/$token/download")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const url = new URL(request.url);
				const segments = url.pathname.split("/").filter(Boolean);
				// /api/shares/:token/download
				const token = segments[2] ?? "";
				if (!token) return errorResponse("That link is not valid.", 404);

				const relativePath = url.searchParams.get("path") ?? "";
				const inline = url.searchParams.get("inline") === "1";

				try {
					const target = await authorizeShareDownload(token, relativePath);
					if (target.isDirectory) {
						return errorResponse(
							"Folders cannot be downloaded directly. Choose a file.",
							400,
						);
					}
					if (inline && target.share.max_downloads !== null) {
						return errorResponse(
							"Previews are disabled for links with a download limit. Download the file instead.",
							403,
						);
					}

					const connection = getConnectionRow(target.share.connection_id);
					const file = await driverFor(connection).read(target.absolutePath);

					if (!inline) {
						incrementShareDownload(target.share, relativePath);
					}

					return fileResponse(file.stream, {
						name: target.name,
						size: file.size ?? target.size,
						inline,
					});
				} catch (error) {
					if (isStorageError(error)) return storageErrorResponse(error);
					return errorResponse(
						error instanceof Error ? error.message : "That link is not valid.",
						403,
					);
				}
			},
		},
	},
});
