import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
	changePassword,
	getAuthState,
	revokeOtherSessions,
	setupAdmin,
	signIn,
	signOut,
	updateAccount,
} from "./auth";
import { assertSameOrigin } from "./request";
import { asActionResult } from "./result";
import { requireUser } from "./sessions";

const email = z
	.string()
	.trim()
	.min(3)
	.max(200)
	.email("Enter a valid email address.");
const password = z.string().min(12, "Use at least 12 characters.").max(200);

export const getAuthStateFn = createServerFn({ method: "GET" }).handler(
	async () => {
		return getAuthState();
	},
);

export const setupFn = createServerFn({ method: "POST" })
	.validator(
		z
			.object({
				setupToken: z
					.string()
					.min(1, "Enter the first-run setup token.")
					.max(200),
				name: z.string().trim().min(1, "Enter your name.").max(80),
				email,
				password,
				confirm: z.string(),
			})
			.refine((value) => value.password === value.confirm, {
				message: "The passwords do not match.",
				path: ["confirm"],
			}),
	)
	.handler(async ({ data }) => {
		assertSameOrigin();
		return asActionResult(() =>
			setupAdmin({
				setupToken: data.setupToken,
				name: data.name,
				email: data.email,
				password: data.password,
			}),
		);
	});

export const loginFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			email,
			password: z.string().min(1, "Enter your password.").max(200),
		}),
	)
	.handler(async ({ data }) => {
		assertSameOrigin();
		return asActionResult(() => signIn(data.email, data.password));
	});

export const logoutFn = createServerFn({ method: "POST" }).handler(async () => {
	assertSameOrigin();
	signOut();
	return { ok: true };
});

export const updateAccountFn = createServerFn({ method: "POST" })
	.validator(z.object({ name: z.string().trim().min(1).max(80), email }))
	.handler(async ({ data }) => {
		assertSameOrigin();
		const user = requireUser();
		return asActionResult(() =>
			updateAccount(user.id, { name: data.name, email: data.email }),
		);
	});

export const changePasswordFn = createServerFn({ method: "POST" })
	.validator(
		z
			.object({
				current: z.string().min(1, "Enter your current password."),
				next: password,
				confirm: z.string(),
			})
			.refine((value) => value.next === value.confirm, {
				message: "The new passwords do not match.",
				path: ["confirm"],
			}),
	)
	.handler(async ({ data }) => {
		assertSameOrigin();
		const user = requireUser();
		return asActionResult(() =>
			changePassword(user.id, data.current, data.next),
		);
	});

export const revokeSessionsFn = createServerFn({ method: "POST" }).handler(
	async () => {
		assertSameOrigin();
		const user = requireUser();
		return asActionResult(() => revokeOtherSessions(user.id));
	},
);
