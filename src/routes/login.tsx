import {
	createFileRoute,
	Link,
	redirect,
	useRouter,
} from "@tanstack/react-router";
import {
	AlertCircle,
	ArrowRight,
	Eye,
	EyeOff,
	KeyRound,
	ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { AuthLayout } from "#/components/brand";
import { Button, Field, Input } from "#/components/ui";
import { getAuthStateFn, loginFn } from "#/server/auth.functions";
import { verifyTotpLoginFn } from "#/server/two-factor.functions";

export const Route = createFileRoute("/login")({
	validateSearch: z.object({ redirect: z.string().optional() }),
	beforeLoad: async () => {
		const state = await getAuthStateFn();
		if (state.needsSetup) throw redirect({ to: "/setup" });
		if (state.user) throw redirect({ to: "/" });
		return { transport: state.transport };
	},
	head: () => ({ meta: [{ title: "Sign in · smb2go" }] }),
	component: LoginPage,
});

function LoginPage() {
	const router = useRouter();
	const { redirect: redirectTo } = Route.useSearch();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [showPassword, setShowPassword] = useState(false);
	const [challengeToken, setChallengeToken] = useState<string | null>(null);
	const [code, setCode] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);

	async function completeSignIn() {
		await router.invalidate();
		const target =
			redirectTo?.startsWith("/") && !redirectTo.startsWith("//")
				? redirectTo
				: "/";
		window.location.assign(target);
	}

	async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError(null);
		setLoading(true);
		try {
			const result = await loginFn({ data: { email, password } });
			if (!result.ok) {
				setError(result.error);
				setLoading(false);
				return;
			}
			if (result.data.status === "totp") {
				setChallengeToken(result.data.challengeToken);
				setPassword("");
				setCode("");
				setLoading(false);
				return;
			}
			await completeSignIn();
		} catch {
			setError("Could not sign in. Check the connection and try again.");
			setLoading(false);
		}
	}

	async function handleVerify(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!challengeToken) return;
		setError(null);
		setLoading(true);
		try {
			const result = await verifyTotpLoginFn({
				data: { challengeToken, code },
			});
			if (!result.ok) {
				setError(result.error);
				setLoading(false);
				return;
			}
			await completeSignIn();
		} catch {
			setError("Could not verify the code. Try again.");
			setLoading(false);
		}
	}

	function resetChallenge() {
		setChallengeToken(null);
		setCode("");
		setError(null);
	}

	return (
		<AuthLayout>
			<div>
				<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-teal-700 ring-1 ring-slate-200">
					{challengeToken ? (
						<ShieldCheck className="h-5 w-5" />
					) : (
						<KeyRound className="h-5 w-5" />
					)}
				</div>
				<h1 className="mt-5 text-[26px] font-semibold tracking-[-0.02em] text-slate-900">
					{challengeToken ? "Two-factor authentication" : "Welcome back"}
				</h1>
				<p className="mt-1.5 text-sm text-slate-500">
					{challengeToken
						? "Enter the 6-digit code from your authenticator app, or one of your recovery codes."
						: "Sign in to reach the shares connected to this gateway."}
				</p>

				{challengeToken ? (
					<form onSubmit={handleVerify} className="mt-7 space-y-4">
						{error ? (
							<div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-relaxed text-rose-700">
								<AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
								{error}
							</div>
						) : null}

						<Field
							label="Authentication code"
							htmlFor="totp-code"
							hint="Recovery codes look like ABCDE-FGHJK."
						>
							<Input
								id="totp-code"
								autoComplete="one-time-code"
								autoFocus
								inputMode="text"
								placeholder="123456"
								value={code}
								onChange={(event) => setCode(event.target.value)}
								required
								maxLength={32}
							/>
						</Field>

						<Button
							type="submit"
							variant="primary"
							size="lg"
							className="w-full"
							loading={loading}
						>
							Verify and sign in
							{loading ? null : <ArrowRight className="h-4 w-4" />}
						</Button>

						<Button
							type="button"
							variant="ghost"
							className="w-full"
							onClick={resetChallenge}
						>
							Back to password
						</Button>
					</form>
				) : (
					<form onSubmit={handleSubmit} className="mt-7 space-y-4">
						{error ? (
							<div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-relaxed text-rose-700">
								<AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
								{error}
							</div>
						) : null}

						<Field label="Email" htmlFor="email">
							<Input
								id="email"
								name="email"
								type="email"
								autoComplete="email"
								autoFocus
								placeholder="you@company.com"
								value={email}
								onChange={(event) => setEmail(event.target.value)}
								required
							/>
						</Field>

						<Field label="Password" htmlFor="password">
							<div className="relative">
								<Input
									id="password"
									name="password"
									type={showPassword ? "text" : "password"}
									autoComplete="current-password"
									placeholder="••••••••"
									className="pr-10"
									value={password}
									onChange={(event) => setPassword(event.target.value)}
									required
								/>
								<button
									type="button"
									onClick={() => setShowPassword((value) => !value)}
									className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
									aria-label={showPassword ? "Hide password" : "Show password"}
								>
									{showPassword ? (
										<EyeOff className="h-4 w-4" />
									) : (
										<Eye className="h-4 w-4" />
									)}
								</button>
							</div>
						</Field>

						<Button
							type="submit"
							variant="primary"
							size="lg"
							className="w-full"
							loading={loading}
						>
							Sign in
							{loading ? null : <ArrowRight className="h-4 w-4" />}
						</Button>
					</form>
				)}

				<p className="mt-5 text-center text-xs text-slate-500">
					First run?{" "}
					<Link
						to="/setup"
						className="font-medium text-teal-700 hover:underline"
					>
						Create the administrator account
					</Link>
				</p>

				<p className="mt-8 text-center text-[11px] text-slate-400">
					Sessions expire after 30 days or 7 days idle. Credentials are stored
					in your Docker volume.
				</p>
			</div>
		</AuthLayout>
	);
}
