import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
	createFolder,
	deleteEntry,
	listDirectory,
	renameEntry,
	statEntry,
} from "./files";
import { assertSameOrigin } from "./request";
import { asActionResult } from "./result";
import { requireUser } from "./sessions";

const connectionId = z.string().min(1);
const path = z.string().max(2048).default("");

export const listFilesFn = createServerFn({ method: "POST" })
	.validator(z.object({ connectionId, path }))
	.handler(async ({ data }) => {
		requireUser();
		return listDirectory(data.connectionId, data.path);
	});

export const statEntryFn = createServerFn({ method: "POST" })
	.validator(z.object({ connectionId, path: z.string().min(1).max(2048) }))
	.handler(async ({ data }) => {
		requireUser();
		return statEntry(data.connectionId, data.path);
	});

export const createFolderFn = createServerFn({ method: "POST" })
	.validator(
		z.object({ connectionId, parent: path, name: z.string().min(1).max(255) }),
	)
	.handler(async ({ data }) => {
		assertSameOrigin();
		const user = requireUser();
		return asActionResult(() =>
			createFolder(data.connectionId, data.parent, data.name, user.id),
		);
	});

export const renameEntryFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			connectionId,
			path: z.string().min(1).max(2048),
			name: z.string().min(1).max(255),
		}),
	)
	.handler(async ({ data }) => {
		assertSameOrigin();
		const user = requireUser();
		return asActionResult(() =>
			renameEntry(data.connectionId, data.path, data.name, user.id),
		);
	});

export const deleteEntryFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			connectionId,
			path: z.string().min(1).max(2048),
			isDirectory: z.boolean(),
		}),
	)
	.handler(async ({ data }) => {
		assertSameOrigin();
		const user = requireUser();
		return asActionResult(async () => {
			await deleteEntry(
				data.connectionId,
				data.path,
				data.isDirectory,
				user.id,
			);
			return true;
		});
	});
