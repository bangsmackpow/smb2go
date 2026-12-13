import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { listActivity } from "./activity";
import {
	deleteConnection,
	getDashboard,
	listConnections,
	saveConnection,
	testDraftConnection,
	testSavedConnection,
} from "./connections";
import { assertSameOrigin } from "./request";
import { asActionResult } from "./result";
import { requireUser } from "./sessions";

const connectionInput = z.object({
	id: z.string().min(1).max(80).optional(),
	name: z.string().trim().min(1, "Give the connection a name.").max(80),
	driver: z.enum(["smb", "local"]),
	host: z.string().trim().max(255).optional(),
	port: z.number().int().min(1).max(65535).optional(),
	share: z.string().trim().max(255).optional(),
	basePath: z.string().max(2048).optional(),
	domain: z.string().trim().max(255).optional(),
	username: z.string().trim().max(255).optional(),
	password: z.string().max(500).optional(),
	rootPath: z.string().trim().max(1024).optional(),
});

export const getDashboardFn = createServerFn({ method: "GET" }).handler(
	async () => {
		requireUser();
		return getDashboard();
	},
);

export const listConnectionsFn = createServerFn({ method: "GET" }).handler(
	async () => {
		requireUser();
		return listConnections();
	},
);

export const saveConnectionFn = createServerFn({ method: "POST" })
	.validator(connectionInput)
	.handler(async ({ data }) => {
		assertSameOrigin();
		const user = requireUser();
		return asActionResult(() => saveConnection(data, user.id));
	});

export const deleteConnectionFn = createServerFn({ method: "POST" })
	.validator(z.object({ id: z.string().min(1) }))
	.handler(async ({ data }) => {
		assertSameOrigin();
		const user = requireUser();
		return asActionResult(() => {
			deleteConnection(data.id, user.id);
			return true;
		});
	});

export const testConnectionFn = createServerFn({ method: "POST" })
	.validator(z.object({ id: z.string().min(1) }))
	.handler(async ({ data }) => {
		assertSameOrigin();
		requireUser();
		return testSavedConnection(data.id);
	});

export const testDraftConnectionFn = createServerFn({ method: "POST" })
	.validator(connectionInput)
	.handler(async ({ data }) => {
		assertSameOrigin();
		requireUser();
		return testDraftConnection(data);
	});

export const listActivityFn = createServerFn({ method: "POST" })
	.validator(z.object({ limit: z.number().int().min(1).max(300).optional() }))
	.handler(async ({ data }) => {
		requireUser();
		return listActivity(data.limit ?? 100);
	});
