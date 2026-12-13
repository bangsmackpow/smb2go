import { createFileRoute } from "@tanstack/react-router";
import { APP_VERSION } from "#/server/config";
import { getDb } from "#/server/db";

export const Route = createFileRoute("/api/health")({
	server: {
		handlers: {
			GET: async () => {
				// Touch the database so the Docker healthcheck also verifies
				// storage access and triggers first-run token logging.
				getDb();
				return Response.json({
					ok: true,
					service: "smb2go",
					version: APP_VERSION,
				});
			},
		},
	},
});
