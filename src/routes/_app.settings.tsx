import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
	Check,
	Copy,
	KeyRound,
	Laptop,
	LockKeyhole,
	Network,
	ShieldCheck,
	ShieldOff,
	Sparkles,
	Zap,
} from "lucide-react";
import { useState } from "react";
import { QrCode } from "#/components/qrcode";
import {
	Badge,
	Button,
	Card,
	Field,
	Input,
	Modal,
	PageHeader,
	toast,
} from "#/components/ui";
import { copyToClipboard } from "#/lib/utils";
import {
	changePasswordFn,
	revokeSessionsFn,
	updateAccountFn,
} from "#/server/auth.functions";
import {
	beginTotpSetupFn,
	confirmTotpSetupFn,
	disableTotpFn,
	regenerateRecoveryCodesFn,
} from "#/server/two-factor.functions";

interface TotpSetupData {
	secret: string;
	uri: string;
	recoveryCodes: string[];
}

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

	const [totpSetup, setTotpSetup] = useState<TotpSetupData | null>(null);
	const [totpCode, setTotpCode] = useState("");
	const [totpError, setTotpError] = useState<string | null>(null);
	const [totpBusy, setTotpBusy] = useState(false);
	const [manageMode, setManageMode] = useState<"recovery" | "disable" | null>(
		null,
	);
	const [managePassword, setManagePassword] = useState("");
	const [manageCode, setManageCode] = useState("");
	const [manageError, setManageError] = useState<string | null>(null);
	const [manageBusy, setManageBusy] = useState(false);
	const [newRecoveryCodes, setNewRecoveryCodes] = useState<string[] | null>(
		null,
	);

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

	async function beginTwoFactor() {
		setTotpBusy(true);
		try {
			const result = await beginTotpSetupFn();
			if (!result.ok) {
				toast.error("Could not start two-factor setup", result.error);
				return;
			}
			setTotpSetup(result.data);
			setTotpCode("");
			setTotpError(null);
		} catch {
			toast.error("Could not start two-factor setup", "Try again.");
		} finally {
			setTotpBusy(false);
		}
	}

	async function confirmTwoFactor(event: React.FormEvent) {
		event.preventDefault();
		setTotpBusy(true);
		setTotpError(null);
		try {
			const result = await confirmTotpSetupFn({ data: { code: totpCode } });
			if (!result.ok) {
				setTotpError(result.error);
				return;
			}
			toast.success(
				"Two-factor authentication enabled",
				"Other sessions were signed out.",
			);
			setTotpSetup(null);
			setTotpCode("");
			await router.invalidate();
		} catch {
			setTotpError("Could not enable two-factor authentication. Try again.");
		} finally {
			setTotpBusy(false);
		}
	}

	function openManage(mode: "recovery" | "disable") {
		setManageMode(mode);
		setManagePassword("");
		setManageCode("");
		setManageError(null);
		setNewRecoveryCodes(null);
	}

	async function submitManage(event: React.FormEvent) {
		event.preventDefault();
		if (!manageMode) return;
		setManageBusy(true);
		setManageError(null);
		try {
			if (manageMode === "recovery") {
				const result = await regenerateRecoveryCodesFn({
					data: { password: managePassword, code: manageCode },
				});
				if (!result.ok) {
					setManageError(result.error);
					return;
				}
				setNewRecoveryCodes(result.data);
				setManagePassword("");
				setManageCode("");
				toast.success("Recovery codes regenerated");
				return;
			}
			const result = await disableTotpFn({
				data: { password: managePassword, code: manageCode },
			});
			if (!result.ok) {
				setManageError(result.error);
				return;
			}
			toast.success("Two-factor authentication disabled");
			setManageMode(null);
			await router.invalidate();
		} catch {
			setManageError("Could not update two-factor authentication. Try again.");
		} finally {
			setManageBusy(false);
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
								Sessions expire after 30 days or 7 days idle. Revoke the others
								if you signed in on a device you no longer use.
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
				<div className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
					<div className="flex items-start gap-3">
						<div className="rounded-lg bg-slate-50 p-2 text-slate-400 ring-1 ring-slate-100">
							<ShieldCheck className="h-4 w-4" />
						</div>
						<div>
							<div className="flex flex-wrap items-center gap-2">
								<h2 className="text-sm font-semibold text-slate-900">
									Two-factor authentication
								</h2>
								<Badge tone={user.twoFactorEnabled ? "success" : "warning"}>
									{user.twoFactorEnabled ? "Enabled" : "Off"}
								</Badge>
							</div>
							<p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-500">
								Require a 6-digit code from an authenticator app at sign-in.
								Recovery codes let you get back in if you lose the device.
							</p>
						</div>
					</div>
					<div className="flex shrink-0 flex-wrap items-center gap-2">
						{user.twoFactorEnabled ? (
							<>
								<Button
									variant="secondary"
									size="sm"
									onClick={() => openManage("recovery")}
								>
									<KeyRound className="h-3.5 w-3.5" />
									Recovery codes
								</Button>
								<Button
									variant="danger-ghost"
									size="sm"
									onClick={() => openManage("disable")}
								>
									<ShieldOff className="h-3.5 w-3.5" />
									Disable
								</Button>
							</>
						) : (
							<Button
								variant="primary"
								size="sm"
								onClick={beginTwoFactor}
								loading={totpBusy}
							>
								Enable 2FA
							</Button>
						)}
					</div>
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
			<Modal
				open={Boolean(totpSetup)}
				onClose={() => setTotpSetup(null)}
				title="Enable two-factor authentication"
				description="Scan the QR code with your authenticator app, then enter a code to confirm."
				size="lg"
				footer={
					<>
						<Button variant="ghost" onClick={() => setTotpSetup(null)}>
							Cancel
						</Button>
						<Button
							type="submit"
							form="totp-setup-form"
							variant="primary"
							loading={totpBusy}
						>
							Enable 2FA
						</Button>
					</>
				}
			>
				{totpSetup ? (
					<div className="space-y-4">
						<div className="flex flex-col items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:flex-row sm:items-start">
							<div className="rounded-lg border border-slate-200 bg-white p-2">
								<QrCode value={totpSetup.uri} className="h-40 w-40" />
							</div>
							<div className="min-w-0">
								<p className="text-[13px] font-medium text-slate-800">
									Can’t scan it?
								</p>
								<p className="mt-1 text-[11px] leading-relaxed text-slate-500">
									Add this secret manually:
								</p>
								<code className="mt-2 block break-all rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-[11px] text-slate-700">
									{totpSetup.secret}
								</code>
								<p className="mt-2 text-[11px] leading-relaxed text-slate-500">
									SHA-1 · 6 digits · 30 seconds
								</p>
							</div>
						</div>

						<RecoveryCodes codes={totpSetup.recoveryCodes} />

						<form id="totp-setup-form" onSubmit={confirmTwoFactor}>
							<Field
								label="Verification code"
								htmlFor="totp-confirm"
								hint="Enter the current 6-digit code to prove the device is paired."
								error={totpError}
							>
								<Input
									id="totp-confirm"
									autoComplete="one-time-code"
									inputMode="numeric"
									placeholder="123456"
									value={totpCode}
									onChange={(event) => setTotpCode(event.target.value)}
									maxLength={6}
									required
								/>
							</Field>
						</form>
					</div>
				) : null}
			</Modal>

			<Modal
				open={Boolean(manageMode)}
				onClose={() => setManageMode(null)}
				title={
					manageMode === "recovery"
						? "Regenerate recovery codes"
						: "Disable two-factor authentication"
				}
				description={
					manageMode === "recovery"
						? "Confirm your password and a current code. Existing recovery codes stop working."
						: "Confirm your password and a current code or recovery code."
				}
				footer={
					newRecoveryCodes ? (
						<Button variant="primary" onClick={() => setManageMode(null)}>
							Done
						</Button>
					) : (
						<>
							<Button variant="ghost" onClick={() => setManageMode(null)}>
								Cancel
							</Button>
							<Button
								type="submit"
								form="totp-manage-form"
								variant={manageMode === "disable" ? "danger" : "primary"}
								loading={manageBusy}
							>
								{manageMode === "disable" ? "Disable 2FA" : "Regenerate codes"}
							</Button>
						</>
					)
				}
			>
				{newRecoveryCodes ? (
					<div className="space-y-3">
						<p className="text-xs leading-relaxed text-slate-500">
							Store these somewhere safe. They will not be shown again.
						</p>
						<RecoveryCodes codes={newRecoveryCodes} />
					</div>
				) : (
					<form
						id="totp-manage-form"
						onSubmit={submitManage}
						className="space-y-4"
					>
						<Field label="Current password" htmlFor="totp-password">
							<Input
								id="totp-password"
								type="password"
								autoComplete="current-password"
								value={managePassword}
								onChange={(event) => setManagePassword(event.target.value)}
								required
							/>
						</Field>
						<Field
							label="Authentication code"
							htmlFor="totp-manage-code"
							hint="A current authenticator code or an unused recovery code."
							error={manageError}
						>
							<Input
								id="totp-manage-code"
								autoComplete="one-time-code"
								value={manageCode}
								onChange={(event) => setManageCode(event.target.value)}
								placeholder="123456 or ABCDE-FGHJK"
								maxLength={32}
								required
							/>
						</Field>
					</form>
				)}
			</Modal>
		</div>
	);
}

function RecoveryCodes({ codes }: { codes: string[] }) {
	return (
		<div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
			<div className="flex items-start justify-between gap-2">
				<div>
					<p className="text-[12px] font-medium text-amber-900">
						Recovery codes
					</p>
					<p className="mt-0.5 text-[11px] leading-relaxed text-amber-800/80">
						Each code can be used once. They are shown only now.
					</p>
				</div>
				<Button
					type="button"
					variant="secondary"
					size="sm"
					onClick={async () => {
						const ok = await copyToClipboard(codes.join("\n"));
						if (ok) toast.success("Recovery codes copied");
						else toast.error("Could not copy", "Select the codes manually.");
					}}
				>
					<Copy className="h-3.5 w-3.5" />
					Copy
				</Button>
			</div>
			<div className="mt-3 grid grid-cols-2 gap-1.5">
				{codes.map((code) => (
					<code
						key={code}
						className="rounded border border-amber-200 bg-white px-2 py-1 text-center font-mono text-[11px] text-slate-700"
					>
						{code}
					</code>
				))}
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
