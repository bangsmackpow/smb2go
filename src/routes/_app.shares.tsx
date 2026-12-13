import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import {
	Check,
	Copy,
	ExternalLink,
	File,
	Folder,
	Link2,
	Lock,
	Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
	Badge,
	Button,
	buttonClass,
	Card,
	EmptyState,
	Modal,
	PageHeader,
	toast,
} from "#/components/ui";
import { formatDate } from "#/lib/format";
import { shareStatusMeta } from "#/lib/status";
import type { ShareStatus, ShareSummary } from "#/lib/types";
import { copyToClipboard } from "#/lib/utils";
import { listSharesFn, revokeShareFn } from "#/server/shares.functions";

export const Route = createFileRoute("/_app/shares")({
	loader: async () => listSharesFn(),
	head: () => ({ meta: [{ title: "Shared links · better owncloud" }] }),
	component: SharesPage,
});

const FILTERS: { value: "all" | ShareStatus; label: string }[] = [
	{ value: "all", label: "All" },
	{ value: "active", label: "Active" },
	{ value: "expired", label: "Expired" },
	{ value: "exhausted", label: "Limit reached" },
	{ value: "revoked", label: "Revoked" },
];

function linkFor(token: string): string {
	return `/s/${token}`;
}

function SharesPage() {
	const shares = Route.useLoaderData();
	const router = useRouter();
	const [filter, setFilter] = useState<"all" | ShareStatus>("all");
	const [revokeTarget, setRevokeTarget] = useState<ShareSummary | null>(null);
	const [revoking, setRevoking] = useState(false);
	const [copiedId, setCopiedId] = useState<string | null>(null);

	const counts = useMemo(() => {
		return {
			all: shares.length,
			active: shares.filter((share) => share.status === "active").length,
			expired: shares.filter((share) => share.status === "expired").length,
			exhausted: shares.filter((share) => share.status === "exhausted").length,
			revoked: shares.filter((share) => share.status === "revoked").length,
		};
	}, [shares]);

	const visible =
		filter === "all"
			? shares
			: shares.filter((share) => share.status === filter);

	async function copyShare(share: ShareSummary) {
		const ok = await copyToClipboard(
			`${window.location.origin}${linkFor(share.token)}`,
		);
		if (ok) {
			setCopiedId(share.id);
			window.setTimeout(
				() => setCopiedId((current) => (current === share.id ? null : current)),
				1800,
			);
			toast.success("Link copied", share.name);
		} else {
			toast.error(
				"Could not copy",
				"Open the link and copy it from the address bar.",
			);
		}
	}

	async function handleRevoke() {
		if (!revokeTarget) return;
		setRevoking(true);
		try {
			const result = await revokeShareFn({ data: { id: revokeTarget.id } });
			if (!result.ok) {
				toast.error("Could not revoke link", result.error);
				return;
			}
			toast.success(
				"Link revoked",
				`${revokeTarget.name} is no longer publicly accessible.`,
			);
			setRevokeTarget(null);
			await router.invalidate();
		} catch {
			toast.error("Could not revoke link", "Try again.");
		} finally {
			setRevoking(false);
		}
	}

	return (
		<div className="space-y-5">
			<PageHeader
				eyebrow="Workspace"
				title="Shared links"
				description="Public links created from your storage. Revoke one and it stops working immediately."
				actions={
					<Link
						to="/files"
						className={buttonClass({ variant: "primary", size: "sm" })}
					>
						<Link2 className="h-3.5 w-3.5" />
						Share a file
					</Link>
				}
			/>

			<div className="flex flex-wrap items-center gap-1.5">
				{FILTERS.map((option) => (
					<button
						key={option.value}
						type="button"
						onClick={() => setFilter(option.value)}
						className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors ${
							filter === option.value
								? "bg-slate-900 text-white"
								: "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
						}`}
					>
						{option.label}
						<span
							className={
								filter === option.value ? "text-slate-300" : "text-slate-400"
							}
						>
							{counts[option.value]}
						</span>
					</button>
				))}
			</div>

			<Card>
				{visible.length === 0 ? (
					<EmptyState
						icon={<Link2 className="h-5 w-5" />}
						title={
							shares.length === 0
								? "No shared links yet"
								: "Nothing in this filter"
						}
						description={
							shares.length === 0
								? "Open a file or folder in the browser and choose Share to create a public link."
								: "Try a different status filter."
						}
						action={
							shares.length === 0 ? (
								<Link
									to="/files"
									className={buttonClass({ variant: "primary", size: "sm" })}
								>
									Browse files
								</Link>
							) : (
								<Button
									variant="secondary"
									size="sm"
									onClick={() => setFilter("all")}
								>
									Show all links
								</Button>
							)
						}
					/>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full min-w-[760px] border-collapse text-left">
							<thead>
								<tr className="border-b border-slate-100">
									<th className="pb-2 pl-5 pt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
										Item
									</th>
									<th className="pb-2 pt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
										Status
									</th>
									<th className="pb-2 pt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
										Downloads
									</th>
									<th className="hidden pb-2 pt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 md:table-cell">
										Expires
									</th>
									<th className="hidden pb-2 pt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 lg:table-cell">
										Created
									</th>
									<th className="w-32 pb-2 pr-5 pt-3" />
								</tr>
							</thead>
							<tbody>
								{visible.map((share) => {
									const status = shareStatusMeta(share.status);
									return (
										<tr
											key={share.id}
											className="group border-b border-slate-100 last:border-0 hover:bg-slate-50/60"
										>
											<td className="py-3 pl-5">
												<div className="flex items-center gap-2.5">
													<div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-500 ring-1 ring-slate-100">
														{share.kind === "dir" ? (
															<Folder className="h-3.5 w-3.5 text-teal-600" />
														) : (
															<File className="h-3.5 w-3.5" />
														)}
													</div>
													<div className="min-w-0">
														<div className="flex items-center gap-1.5">
															<p className="max-w-[240px] truncate text-[13px] font-medium text-slate-900">
																{share.name}
															</p>
															{share.hasPassword ? (
																<Lock className="h-3 w-3 shrink-0 text-slate-400" />
															) : null}
														</div>
														<p className="max-w-[280px] truncate text-[11px] text-slate-500">
															{share.connectionName} · /{share.path}
														</p>
													</div>
												</div>
											</td>
											<td className="py-3 pr-3">
												<Badge tone={status.tone}>{status.label}</Badge>
											</td>
											<td className="py-3 pr-3 text-[12px] tabular-nums text-slate-600">
												{share.downloadCount}
												{share.maxDownloads ? (
													<span className="text-slate-400">
														{" "}
														/ {share.maxDownloads}
													</span>
												) : null}
											</td>
											<td className="hidden py-3 pr-3 text-[12px] text-slate-500 md:table-cell">
												{share.expiresAt
													? formatDate(share.expiresAt)
													: "Never"}
											</td>
											<td className="hidden py-3 pr-3 text-[12px] text-slate-500 lg:table-cell">
												{formatDate(share.createdAt)}
											</td>
											<td className="py-3 pr-5">
												<div className="flex items-center justify-end gap-0.5">
													<Button
														variant="ghost"
														size="icon-xs"
														onClick={() => copyShare(share)}
														aria-label={`Copy link for ${share.name}`}
														title="Copy link"
													>
														{copiedId === share.id ? (
															<Check className="h-3.5 w-3.5 text-emerald-600" />
														) : (
															<Copy className="h-3.5 w-3.5" />
														)}
													</Button>
													<a
														href={linkFor(share.token)}
														target="_blank"
														rel="noreferrer"
														className={buttonClass({
															variant: "ghost",
															size: "icon-xs",
														})}
														aria-label={`Open link for ${share.name}`}
														title="Open link"
													>
														<ExternalLink className="h-3.5 w-3.5" />
													</a>
													{share.status === "active" ||
													share.status === "exhausted" ? (
														<Button
															variant="danger-ghost"
															size="icon-xs"
															onClick={() => setRevokeTarget(share)}
															aria-label={`Revoke link for ${share.name}`}
															title="Revoke"
														>
															<Trash2 className="h-3.5 w-3.5" />
														</Button>
													) : null}
												</div>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				)}
			</Card>

			<p className="text-[11px] text-slate-400">
				Tip: use a password and an expiry date for links that leave your
				organisation. Downloads through public links are recorded in the
				activity log.
			</p>

			<Modal
				open={Boolean(revokeTarget)}
				onClose={() => setRevokeTarget(null)}
				title="Revoke this link?"
				description="The URL stops working immediately. The underlying file stays untouched."
				size="sm"
				footer={
					<>
						<Button variant="ghost" onClick={() => setRevokeTarget(null)}>
							Cancel
						</Button>
						<Button variant="danger" onClick={handleRevoke} loading={revoking}>
							Revoke link
						</Button>
					</>
				}
			>
				<p className="text-sm leading-relaxed text-slate-600">
					<span className="font-medium text-slate-900">
						{revokeTarget?.name}
					</span>{" "}
					will no longer be accessible to anyone with the link.
				</p>
			</Modal>
		</div>
	);
}
