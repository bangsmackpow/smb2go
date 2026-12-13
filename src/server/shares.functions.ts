import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { assertSameOrigin } from "./request";
import { asActionResult } from "./result";
import { requireUser } from "./sessions";
import { createShare, getPublicShare, listShares, revokeShare } from "./shares";

export const listSharesFn = createServerFn({ method: "GET" }).handler(
	async () => {
		requireUser();
		return listShares();
	},
);

export const createShareFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			connectionId: z.string().min(1),
			path: z.string().min(1).max(2048),
			password: z.string().max(200).optional(),
			expiresAt: z.string().max(40).nullable().optional(),
			maxDownloads: z.number().int().min(1).max(100_000).nullable().optional(),
		}),
	)
	.handler(async ({ data }) => {
		assertSameOrigin();
		const user = requireUser();
		return asActionResult(() =>
			createShare(
				{
					connectionId: data.connectionId,
					path: data.path,
					password: data.password,
					expiresAt: data.expiresAt ?? null,
					maxDownloads: data.maxDownloads ?? null,
				},
				user.id,
			),
		);
	});

export const revokeShareFn = createServerFn({ method: "POST" })
	.validator(z.object({ id: z.string().min(1) }))
	.handler(async ({ data }) => {
		assertSameOrigin();
		const user = requireUser();
		return asActionResult(() => {
			revokeShare(data.id, user.id);
			return true;
		});
	});

export const getPublicShareFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			token: z.string().min(6).max(200),
			path: z.string().max(2048).default(""),
			password: z.string().max(200).optional(),
		}),
	)
	.handler(async ({ data }) => {
		return getPublicShare(data.token, data.path, data.password);
	});
