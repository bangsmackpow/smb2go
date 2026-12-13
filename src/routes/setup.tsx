import {
	createFileRoute,
	Link,
	redirect,
	useRouter,
} from "@tanstack/react-router";
import { AlertCircle, ArrowRight, Check, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { AuthLayout } from "#/components/brand";
import { Button, Field, Input } from "#/components/ui";
import { getAuthStateFn, setupFn } from "#/server/auth.functions";

export const Route = createFileRoute("/setup")({
	beforeLoad: async () => {
		const state = await getAuthStateFn();
		if (!state.needsSetup) throw redirect({ to: state.user ? "/" : "/login" });
		return { transport: state.transport };
	},
	head: () => ({ meta: [{ title: "Set up smb2go" }] }),
	component: SetupPage,
});

function SetupPage() {
	const router = useRouter();
	const [setupToken, setSetupToken] = useState("");
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [confirm, setConfirm] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);

	async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError(null);
		if (password !== confirm) {
			setError("The passwords do not match.");
			return;
		}
		setLoading(true);
		try {
			const result = await setupFn({
				data: { setupToken, name, email, password, confirm },
			});
			if (!result.ok) {
				setError(result.error);
				setLoading(false);
				return;
			}
			await router.invalidate();
			window.location.assign("/");
		} catch {
			setError("Could not create the account. Try again.");
			setLoading(false);
		}
	}

	return (
		<AuthLayout>
			<div>
				<p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-700">
					First run
				</p>
				<h1 className="mt-1 text-[26px] font-semibold tracking-[-0.02em] text-slate-900">
					Create the administrator account
				</h1>
				<p className="mt-1.5 text-sm leading-relaxed text-slate-500">
					This account manages connections, links, and sessions. You can add
					more people later.
				</p>

				<form onSubmit={handleSubmit} className="mt-7 space-y-4">
					{error ? (
						<div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-relaxed text-rose-700">
							<AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
							{error}
						</div>
					) : null}

					<Field
						label="Setup token"
						htmlFor="setup-token"
						hint="Printed in the container logs on first start. Run: docker compose logs app"
					>
						<Input
							id="setup-token"
							autoComplete="off"
							placeholder="Paste the first-run token"
							value={setupToken}
							onChange={(event) => setSetupToken(event.target.value)}
							required
						/>
					</Field>

					<Field label="Name" htmlFor="name">
						<Input
							id="name"
							autoComplete="name"
							placeholder="Alex Morgan"
							value={name}
							onChange={(event) => setName(event.target.value)}
							required
						/>
					</Field>

					<Field label="Email" htmlFor="email">
						<Input
							id="email"
							type="email"
							autoComplete="email"
							placeholder="you@company.com"
							value={email}
							onChange={(event) => setEmail(event.target.value)}
							required
						/>
					</Field>

					<div className="grid gap-4 sm:grid-cols-2">
						<Field label="Password" htmlFor="password">
							<Input
								id="password"
								type="password"
								autoComplete="new-password"
								placeholder="At least 12 characters"
								value={password}
								onChange={(event) => setPassword(event.target.value)}
								required
								minLength={12}
							/>
						</Field>
						<Field label="Confirm" htmlFor="confirm">
							<Input
								id="confirm"
								type="password"
								autoComplete="new-password"
								placeholder="Repeat password"
								value={confirm}
								onChange={(event) => setConfirm(event.target.value)}
								required
								minLength={12}
							/>
						</Field>
					</div>

					<Button
						type="submit"
						variant="primary"
						size="lg"
						className="w-full"
						loading={loading}
					>
						Create account
						{loading ? null : <ArrowRight className="h-4 w-4" />}
					</Button>
				</form>

				<div className="mt-6 space-y-2 rounded-lg border border-slate-200/80 bg-white px-3 py-3">
					{[
						"Stored in your Docker volume",
						"Hashed with scrypt",
						"No external identity provider",
					].map((item) => (
						<div
							key={item}
							className="flex items-center gap-2 text-[11px] text-slate-500"
						>
							<Check className="h-3.5 w-3.5 text-teal-600" />
							{item}
						</div>
					))}
				</div>

				<p className="mt-5 flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
					<ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
					Already set up?{" "}
					<Link
						to="/login"
						className="font-medium text-teal-700 hover:underline"
					>
						Sign in
					</Link>
				</p>
			</div>
		</AuthLayout>
	);
}
