import {
	Check,
	Copy,
	ExternalLink,
	Link2,
	Lock,
	ShieldCheck,
} from "lucide-react";
import { useMemo, useState } from "react";
import { formatDate } from "#/lib/format";
import type { FileEntry, ShareSummary } from "#/lib/types";
import { copyToClipboard } from "#/lib/utils";
import { createShareFn } from "#/server/shares.functions";
import { Button, Field, Input, Modal, Select, toast } from "./ui";

const EXPIRY_OPTIONS = [
	{ value: "never", label: "Never expires" },
	{ value: "1", label: "24 hours" },
	{ value: "7", label: "7 days" },
	{ value: "30", label: "30 days" },
	{ value: "custom", label: "Choose a date" },
];

export function ShareModal({
	open,
	onClose,
	connectionId,
	entry,
}: {
	open: boolean;
	onClose: () => void;
	connectionId: string;
	entry: FileEntry | null;
}) {
	const [password, setPassword] = useState("");
	const [expiry, setExpiry] = useState("never");
	const [customDate, setCustomDate] = useState("");
	const [maxDownloads, setMaxDownloads] = useState("");
	const [creating, setCreating] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [created, setCreated] = useState<ShareSummary | null>(null);
	const [copied, setCopied] = useState(false);

	const shareUrl = useMemo(() => {
		if (!created || typeof window === "undefined") return "";
		return `${window.location.origin}/s/${created.token}`;
	}, [created]);

	function reset() {
		setPassword("");
		setExpiry("never");
		setCustomDate("");
		setMaxDownloads("");
		setCreating(false);
		setError(null);
		setCreated(null);
		setCopied(false);
	}

	function handleClose() {
		reset();
		onClose();
	}

	async function handleCreate(event: React.FormEvent) {
		event.preventDefault();
		if (!entry) return;
		setError(null);
		setCreating(true);
		try {
			let expiresAt: string | null = null;
			if (expiry === "custom") {
				if (!customDate) {
					setError("Choose an expiry date.");
					setCreating(false);
					return;
				}
				expiresAt = new Date(`${customDate}T23:59:59Z`).toISOString();
			} else if (expiry !== "never") {
				expiresAt = new Date(
					Date.now() + Number(expiry) * 24 * 60 * 60 * 1000,
				).toISOString();
			}

			const limit = maxDownloads.trim() ? Number(maxDownloads) : null;
			if (limit !== null && (!Number.isInteger(limit) || limit < 1)) {
				setError("Download limits must be a whole number of at least 1.");
				setCreating(false);
				return;
			}

			const result = await createShareFn({
				data: {
					connectionId,
					path: entry.path,
					password: password.trim() || undefined,
					expiresAt,
					maxDownloads: limit,
				},
			});
			if (!result.ok) {
				setError(result.error);
				setCreating(false);
				return;
			}
			setCreated(result.data);
			toast.success("Link created", `${entry.name} is ready to share.`);
		} catch {
			setError("Could not create the link. Try again.");
		} finally {
			setCreating(false);
		}
	}

	async function copy() {
		const ok = await copyToClipboard(shareUrl);
		setCopied(ok);
		if (ok) toast.success("Link copied");
		else toast.error("Could not copy", "Select the link and copy it manually.");
	}

	return (
		<Modal
			open={open}
			onClose={handleClose}
			title={created ? "Link ready" : "Share a link"}
			description={
				created
					? "Anyone with this link can open the item until it expires or is revoked."
					: "Create a public link to this item. No account is required to open it."
			}
			footer={
				created ? (
					<>
						<Button variant="ghost" onClick={reset}>
							Create another
						</Button>
						<Button variant="primary" onClick={handleClose}>
							Done
						</Button>
					</>
				) : (
					<>
						<Button variant="ghost" onClick={handleClose}>
							Cancel
						</Button>
						<Button
							type="submit"
							form="share-form"
							variant="primary"
							loading={creating}
						>
							<Link2 className="h-4 w-4" />
							Create link
						</Button>
					</>
				)
			}
		>
			{created ? (
				<div className="space-y-4">
					<div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3">
						<div className="rounded-lg bg-white p-1.5 text-emerald-600 ring-1 ring-emerald-100">
							<Check className="h-4 w-4" />
						</div>
						<div className="min-w-0">
							<p className="text-[13px] font-medium text-emerald-900">
								{created.name}
							</p>
							<p className="text-[11px] text-emerald-700/80">
								{created.kind === "dir" ? "Folder" : "File"} ·{" "}
								{created.expiresAt
									? `expires ${formatDate(created.expiresAt)}`
									: "no expiry"}
								{created.maxDownloads
									? ` · ${created.maxDownloads} downloads max`
									: ""}
								{created.hasPassword ? " · password protected" : ""}
							</p>
						</div>
					</div>

					<div>
						<p className="text-[13px] font-medium text-slate-700">
							Public link
						</p>
						<div className="mt-1.5 flex gap-2">
							<Input
								readOnly
								value={shareUrl}
								onFocus={(event) => event.currentTarget.select()}
							/>
							<Button variant="secondary" onClick={copy} className="shrink-0">
								{copied ? (
									<Check className="h-4 w-4 text-emerald-600" />
								) : (
									<Copy className="h-4 w-4" />
								)}
								{copied ? "Copied" : "Copy"}
							</Button>
						</div>
					</div>

					<Button
						variant="secondary"
						size="sm"
						onClick={() =>
							window.open(shareUrl, "_blank", "noopener,noreferrer")
						}
					>
						<ExternalLink className="h-3.5 w-3.5" />
						Open link
					</Button>

					{created.hasPassword ? (
						<p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
							<Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
							Share the password separately. It cannot be recovered after you
							close this dialog.
						</p>
					) : null}
				</div>
			) : (
				<form id="share-form" onSubmit={handleCreate} className="space-y-4">
					<div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3">
						<div className="rounded-lg bg-white p-1.5 text-teal-700 ring-1 ring-slate-200">
							<Link2 className="h-4 w-4" />
						</div>
						<div className="min-w-0">
							<p className="truncate text-[13px] font-medium text-slate-900">
								{entry?.name}
							</p>
							<p className="text-[11px] text-slate-500">
								{entry?.type === "dir" ? "Folder" : "File"}
								{entry?.path ? ` · /${entry.path}` : ""}
							</p>
						</div>
					</div>

					<div className="grid gap-4 sm:grid-cols-2">
						<Field label="Expiry" htmlFor="share-expiry">
							<Select
								id="share-expiry"
								value={expiry}
								onChange={(event) => setExpiry(event.target.value)}
							>
								{EXPIRY_OPTIONS.map((option) => (
									<option key={option.value} value={option.value}>
										{option.label}
									</option>
								))}
							</Select>
						</Field>
						<Field
							label="Password"
							htmlFor="share-password"
							optional
							hint="At least 10 characters. Viewers must enter it once."
						>
							<Input
								id="share-password"
								type="text"
								value={password}
								onChange={(event) => setPassword(event.target.value)}
								placeholder="No password"
								autoComplete="off"
							/>
						</Field>
					</div>

					{expiry === "custom" ? (
						<Field label="Expiry date" htmlFor="share-date">
							<Input
								id="share-date"
								type="date"
								value={customDate}
								min={new Date().toISOString().slice(0, 10)}
								onChange={(event) => setCustomDate(event.target.value)}
							/>
						</Field>
					) : null}

					<Field
						label="Download limit"
						htmlFor="share-limit"
						optional
						hint="Leave blank for unlimited downloads. Previews are disabled when a limit is set."
					>
						<Input
							id="share-limit"
							inputMode="numeric"
							value={maxDownloads}
							onChange={(event) => setMaxDownloads(event.target.value)}
							placeholder="Unlimited"
						/>
					</Field>

					{error ? (
						<div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-relaxed text-rose-700">
							{error}
						</div>
					) : null}

					<div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
						<ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
						Links are backed by this gateway. Revoking a link takes effect
						immediately.
					</div>
				</form>
			)}
		</Modal>
	);
}
