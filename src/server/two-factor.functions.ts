import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { assertSameOrigin } from "./request";
import { asActionResult } from "./result";
import { requireUser } from "./sessions";
import {
	confirmTotpSetup,
	disableTotp,
	regenerateRecoveryCodes,
	startTotpSetup,
	verifyLoginChallenge,
} from "./two-factor";

const code = z.string().trim().min(6, "Enter the 6-digit code.").max(32);
const password = z.string().min(1, "Enter your password.").max(200);

export const verifyTotpLoginFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			challengeToken: z.string().min(20).max(200),
			code,
		}),
	)
	.handler(async ({ data }) => {
		assertSameOrigin();
		return asActionResult(() =>
			verifyLoginChallenge(data.challengeToken, data.code),
		);
	});

export const beginTotpSetupFn = createServerFn({ method: "POST" }).handler(
	async () => {
		assertSameOrigin();
		const user = requireUser();
		return asActionResult(() => startTotpSetup(user.id));
	},
);

export const confirmTotpSetupFn = createServerFn({ method: "POST" })
	.validator(z.object({ code }))
	.handler(async ({ data }) => {
		assertSameOrigin();
		const user = requireUser();
		return asActionResult(() => confirmTotpSetup(user.id, data.code));
	});

export const disableTotpFn = createServerFn({ method: "POST" })
	.validator(z.object({ password, code }))
	.handler(async ({ data }) => {
		assertSameOrigin();
		const user = requireUser();
		return asActionResult(() => disableTotp(user.id, data.password, data.code));
	});

export const regenerateRecoveryCodesFn = createServerFn({ method: "POST" })
	.validator(z.object({ password, code }))
	.handler(async ({ data }) => {
		assertSameOrigin();
		const user = requireUser();
		return asActionResult(() =>
			regenerateRecoveryCodes(user.id, data.password, data.code),
		);
	});
