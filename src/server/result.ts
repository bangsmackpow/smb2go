import { isRedirect } from "@tanstack/react-router";

export type ActionResult<T> =
	| { ok: true; data: T }
	| { ok: false; error: string };

export async function asActionResult<T>(
	operation: () => T | Promise<T>,
): Promise<ActionResult<T>> {
	try {
		return { ok: true, data: await operation() };
	} catch (error) {
		if (isRedirect(error)) throw error;
		return {
			ok: false,
			error:
				error instanceof Error
					? error.message
					: "Something went wrong. Try again.",
		};
	}
}
