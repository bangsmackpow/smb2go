import { createFileRoute } from "@tanstack/react-router";
import { APP_VERSION } from "#/server/config";

export const Route = createFileRoute("/api/health")({
	server: {
		handlers: {
			GET: async () => {
				return Response.json({
					ok: true,
					service: "better-owncloud",
					version: APP_VERSION,
				});
			},
		},
	},
});
