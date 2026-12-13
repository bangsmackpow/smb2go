import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
	Check,
	KeyRound,
	Laptop,
	LockKeyhole,
	Network,
	ShieldCheck,
	Sparkles,
	Zap,
} from "lucide-react";
import { useState } from "react";
import {
	Badge,
	Button,
	Card,
	Field,
	Input,
	PageHeader,
	toast,
} from "#/components/ui";
import {
	changePasswordFn,
	revokeSessionsFn,
	updateAccountFn,
} from "#/server/auth.functions";

export const Route = createFileRoute("/_app/settings")({
	head: () => ({ meta: [{ title: "Settings · smb2go" }] }),
	component: SettingsPage,
});

function SettingsPage() {
	const router = useRouter();
	const context = Route.useRouteContext();
	const { user, transport, version, demoEnabled } = context;

	const [name, setName] = useState(user.name);
	const [email, setEmail] = useState(user.email);
	const [savingAccount, setSavingAccount] = useState(false);

	const [current, setCurrent] = useState("");
	const [next, setNext] = useState("");
	const [confirm, setConfirm] = useState("");
	const [savingPassword, setSavingPassword] = useState(false);
	const [revoking, setRevoking] = useState(false);

	async function saveAccount(event: React.FormEvent) {
		event.preventDefault();
		setSavingAccount(true);
		try {
			const result = await updateAccountFn({ data: { name, email } });
			if (!result.ok) {
				toast.error("Could not update account", result.error);
				return;
			}
			toast.success("Account updated");
			await router.invalidate();
		} catch {
			toast.error("Could not update account", "Try again.");
		} finally {
			setSavingAccount(false);
		}
	}

	async function savePassword(event: React.FormEvent) {
		event.preventDefault();
		if (next !== confirm) {
			toast.error("Passwords do not match", "Re-enter the new password.");
			return;
		}
		setSavingPassword(true);
		try {
			const result = await changePasswordFn({
				data: { current, next, confirm },
			});
			if (!result.ok) {
				toast.error("Could not change password", result.error);
				return;
			}
			toast.success(
				"Password changed",
				result.data > 0
					? `${result.data} other ${result.data === 1 ? "session was" : "sessions were"} revoked.`
					: undefined,
			);
			setCurrent("");
			setNext("");
			setConfirm("");
		} catch {
			toast.error("Could not change password", "Try again.");
		} finally {
			setSavingPassword(false);
		}
	}

	async function revokeOthers() {
		setRevoking(true);
		try {
			const result = await revokeSessionsFn();
			if (!result.ok) {
				toast.error("Could not revoke sessions", result.error);
				return;
			}
			toast.success(
				result.data > 0 ? "Other sessions revoked" : "No other sessions",
				result.data > 0
					? `${result.data} ${result.data === 1 ? "session was" : "sessions were"} signed out.`
					: "This browser is the only active session.",
			);
		} catch {
			toast.error("Could not revoke sessions", "Try again.");
		} finally {
			setRevoking(false);
		}
	}

	return (
		<div className="space-y-6">
			<PageHeader
				eyebrow="Admin"
				title="Settings"
				description="Account, sessions, and the transport protecting this gateway."
			/>

			<div className="grid gap-5 lg:grid-cols-2">
				<Card>
					<div className="border-b border-slate-100 px-5 py-4">
						<h2 className="text-sm font-semibold text-slate-900">Account</h2>
						<p className="text-xs text-slate-500">
							Your administrator profile on this gateway.
						</p>
					</div>
					<form onSubmit={saveAccount} className="space-y-4 px-5 py-4">
						<Field label="Name" htmlFor="account-name">
							<Input
								id="account-name"
								value={name}
								onChange={(event) => setName(event.target.value)}
								required
							/>
						</Field>
						<Field label="Email" htmlFor="account-email">
							<Input
								id="account-email"
								type="email"
								value={email}
								onChange={(event) => setEmail(event.target.value)}
								required
							/>
						</Field>
						<div className="flex items-center justify-between pt-1">
							<p className="text-[11px] text-slate-400">Role: {user.role}</p>
							<Button
								type="submit"
								variant="primary"
								size="sm"
								loading={savingAccount}
							>
								Save profile
							</Button>
						</div>
					</form>
				</Card>

				<Card>
					<div className="border-b border-slate-100 px-5 py-4">
						<h2 className="text-sm font-semibold text-slate-900">Password</h2>
						<p className="text-xs text-slate-500">
							Changing it signs out every other session.
						</p>
					</div>
					<form onSubmit={savePassword} className="space-y-4 px-5 py-4">
						<Field label="Current password" htmlFor="password-current">
							<Input
								id="password-current"
								type="password"
								autoComplete="current-password"
								value={current}
								onChange={(event) => setCurrent(event.target.value)}
								required
							/>
						</Field>
						<div className="grid gap-4 sm:grid-cols-2">
							<Field label="New password" htmlFor="password-next">
								<Input
									id="password-next"
									type="password"
									autoComplete="new-password"
									value={next}
									onChange={(event) => setNext(event.target.value)}
									minLength={12}
									required
								/>
							</Field>
							<Field label="Confirm" htmlFor="password-confirm">
								<Input
									id="password-confirm"
									type="password"
									autoComplete="new-password"
									value={confirm}
									onChange={(event) => setConfirm(event.target.value)}
									minLength={12}
									required
								/>
							</Field>
						</div>
						<div className="flex justify-end pt-1">
							<Button
								type="submit"
								variant="primary"
								size="sm"
								loading={savingPassword}
							>
								<KeyRound className="h-3.5 w-3.5" />
								Change password
							</Button>
						</div>
					</form>
				</Card>
			</div>

			<Card>
				<div className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
					<div className="flex items-start gap-3">
						<div className="rounded-lg bg-slate-50 p-2 text-slate-400 ring-1 ring-slate-100">
							<Laptop className="h-4 w-4" />
						</div>
						<div>
							<h2 className="text-sm font-semibold text-slate-900">Sessions</h2>
							<p className="text-xs leading-relaxed text-slate-500">
								Sessions last 30 days. Revoke the others if you signed in on a
								device you no longer use.
							</p>
							<p className="mt-1 text-[11px] text-slate-400">
								Signed in as {user.email}
							</p>
						</div>
					</div>
					<Button
						variant="secondary"
						size="sm"
						onClick={revokeOthers}
						loading={revoking}
						className="shrink-0"
					>
						Sign out other sessions
					</Button>
				</div>
			</Card>

			<Card>
				<div className="border-b border-slate-100 px-5 py-4">
					<h2 className="text-sm font-semibold text-slate-900">
						Transport and security
					</h2>
					<p className="text-xs text-slate-500">
						How browsers reach this container, and how secrets are kept.
					</p>
				</div>
				<div className="divide-y divide-slate-100">
					<SecurityRow
						icon={<ShieldCheck className="h-4 w-4" />}
						label="Browser to gateway"
						value={
							transport.secure
								? `TLS active · ${transport.httpVersion}`
								: "Plain HTTP"
						}
						tone={transport.secure ? "success" : "warning"}
						badge={transport.secure ? "TLS" : "No TLS"}
					/>
					<SecurityRow
						icon={<Zap className="h-4 w-4" />}
						label="HTTP/3 (QUIC)"
						value={
							transport.quicProxy
								? transport.quicProxy
								: "Terminated by your reverse proxy. Nginx Proxy Manager provides HTTP/2 today."
						}
						tone={transport.quicProxy ? "success" : "teal"}
						badge={transport.quicProxy ? "Active" : "Proxy"}
					/>
					<SecurityRow
						icon={<Network className="h-4 w-4" />}
						label="Proxy headers"
						value={
							transport.trustProxy
								? "Trusted from the reverse proxy"
								: "Ignored — set SMB2GO_TRUST_PROXY=1 behind a proxy"
						}
						tone={transport.trustProxy ? "success" : "warning"}
						badge={transport.trustProxy ? "Trusted" : "Direct"}
					/>
					<SecurityRow
						icon={<LockKeyhole className="h-4 w-4" />}
						label="SMB credentials"
						value="AES-256-GCM at rest, decrypted only for an active request"
						tone="success"
						badge="Encrypted"
					/>
					<SecurityRow
						icon={<Check className="h-4 w-4" />}
						label="Account passwords"
						value="scrypt with a per-user salt"
						tone="outline"
						badge="Hashed"
					/>
				</div>
				<div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-3">
					<p className="text-[11px] text-slate-500">
						Public address:{" "}
						<span className="font-mono">
							{transport.publicUrl ?? transport.host ?? "not set"}
						</span>
					</p>
					<Badge tone="neutral">v{version}</Badge>
				</div>
			</Card>

			<div className="grid gap-5 lg:grid-cols-2">
				<Card className="p-5">
					<div className="flex items-start gap-3">
						<div className="rounded-lg bg-teal-50 p-2 text-teal-700 ring-1 ring-teal-100">
							<Sparkles className="h-4 w-4" />
						</div>
						<div>
							<h2 className="text-sm font-semibold text-slate-900">
								Demo library
							</h2>
							<p className="mt-1 text-xs leading-relaxed text-slate-500">
								{demoEnabled
									? "Enabled. The local demo library is seeded on boot so you can explore the product. Set SMB2GO_DEMO=0 to turn it off."
									: "Disabled. Set SMB2GO_DEMO=1 or remove the variable to seed the demo library again."}
							</p>
						</div>
					</div>
				</Card>

				<Card className="p-5">
					<div className="flex items-start gap-3">
						<div className="rounded-lg bg-slate-50 p-2 text-slate-400 ring-1 ring-slate-100">
							<KeyRound className="h-4 w-4" />
						</div>
						<div>
							<h2 className="text-sm font-semibold text-slate-900">Secrets</h2>
							<p className="mt-1 text-xs leading-relaxed text-slate-500">
								Set{" "}
								<code className="rounded bg-slate-100 px-1 py-0.5 text-[10px]">
									SMB2GO_SECRET
								</code>{" "}
								in your environment to control the credential-encryption key. If
								it is unset, the gateway generates one at{" "}
								<code className="rounded bg-slate-100 px-1 py-0.5 text-[10px]">
									/data/secret.key
								</code>
								. Keep that volume backed up.
							</p>
						</div>
					</div>
				</Card>
			</div>
		</div>
	);
}

function SecurityRow({
	icon,
	label,
	value,
	tone,
	badge,
}: {
	icon: React.ReactNode;
	label: string;
	value: string;
	tone: "success" | "warning" | "teal" | "outline";
	badge: string;
}) {
	return (
		<div className="flex flex-wrap items-center gap-3 px-5 py-3.5">
			<span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-400 ring-1 ring-slate-100">
				{icon}
			</span>
			<div className="min-w-0 flex-1">
				<p className="text-[12px] font-medium text-slate-800">{label}</p>
				<p className="text-[11px] leading-relaxed text-slate-500">{value}</p>
			</div>
			<Badge tone={tone}>{badge}</Badge>
		</div>
	);
}
