import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import {
	AlertTriangle,
	ChevronRight,
	FolderOpen,
	HardDrive,
	Pencil,
	Plus,
	RefreshCw,
	Server,
	Trash2,
} from "lucide-react";
import { useState } from "react";
import { ConnectionModal } from "#/components/connection-modal";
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
import { formatRelative } from "#/lib/format";
import { connectionStatusMeta, connectionTarget } from "#/lib/status";
import type { ConnectionSummary } from "#/lib/types";
import {
	deleteConnectionFn,
	listConnectionsFn,
	testConnectionFn,
} from "#/server/connections.functions";

export const Route = createFileRoute("/_app/connections")({
	loader: async () => listConnectionsFn(),
	head: () => ({ meta: [{ title: "Connections · better owncloud" }] }),
	component: ConnectionsPage,
});

function ConnectionsPage() {
	const connections = Route.useLoaderData();
	const router = useRouter();
	const [modalOpen, setModalOpen] = useState(false);
	const [editing, setEditing] = useState<ConnectionSummary | null>(null);
	const [deleteTarget, setDeleteTarget] = useState<ConnectionSummary | null>(
		null,
	);
	const [deleting, setDeleting] = useState(false);
	const [testingId, setTestingId] = useState<string | null>(null);

	const online = connections.filter(
		(connection) => connection.status === "online",
	).length;

	function openAdd() {
		setEditing(null);
		setModalOpen(true);
	}

	function openEdit(connection: ConnectionSummary) {
		setEditing(connection);
		setModalOpen(true);
	}

	async function handleTest(connection: ConnectionSummary) {
		setTestingId(connection.id);
		try {
			const result = await testConnectionFn({ data: { id: connection.id } });
			if (result.ok) {
				toast.success("Connection is reachable", result.message);
			} else {
				toast.error("Connection failed", result.message);
			}
			await router.invalidate();
		} catch {
			toast.error("Test failed", "The gateway could not run the test.");
		} finally {
			setTestingId(null);
		}
	}

	async function handleDelete() {
		if (!deleteTarget) return;
		setDeleting(true);
		try {
			const result = await deleteConnectionFn({
				data: { id: deleteTarget.id },
			});
			if (!result.ok) {
				toast.error("Could not remove connection", result.error);
				return;
			}
			toast.success(
				"Connection removed",
				`${deleteTarget.name} and its links were deleted.`,
			);
			setDeleteTarget(null);
			await router.invalidate();
		} catch {
			toast.error("Could not remove connection", "Try again.");
		} finally {
			setDeleting(false);
		}
	}

	return (
		<div className="space-y-6">
			<PageHeader
				eyebrow="Setup"
				title="Connections"
				description="SMB shares and folders this gateway can reach. Credentials stay encrypted in the local database."
				actions={
					<Button variant="primary" onClick={openAdd}>
						<Plus className="h-4 w-4" />
						Add connection
					</Button>
				}
			/>

			{connections.length > 0 ? (
				<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
					<span className="inline-flex items-center gap-1.5">
						<span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
						{online} online
					</span>
					<span>{connections.length} configured</span>
					<Link
						to="/files"
						className="font-medium text-teal-700 hover:underline"
					>
						Browse files
					</Link>
				</div>
			) : null}

			{connections.length === 0 ? (
				<Card>
					<EmptyState
						icon={<Server className="h-5 w-5" />}
						title="Connect your first share"
						description="Add the host, share name, and a service account. The gateway opens SMB2/3 sessions from inside your network."
						action={
							<Button variant="primary" size="sm" onClick={openAdd}>
								<Plus className="h-3.5 w-3.5" />
								Add connection
							</Button>
						}
					/>
				</Card>
			) : (
				<div className="space-y-3">
					{connections.map((connection) => {
						const status = connectionStatusMeta(connection.status);
						const isTesting = testingId === connection.id;
						return (
							<Card key={connection.id} className="overflow-hidden">
								<div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start">
									<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-500 ring-1 ring-slate-100">
										{connection.driver === "smb" ? (
											<HardDrive className="h-[18px] w-[18px]" />
										) : (
											<FolderOpen className="h-[18px] w-[18px]" />
										)}
									</div>

									<div className="min-w-0 flex-1">
										<div className="flex flex-wrap items-center gap-2">
											<h2 className="text-[15px] font-semibold text-slate-900">
												{connection.name}
											</h2>
											<Badge tone={status.tone}>{status.label}</Badge>
											<Badge tone="outline">
												{connection.driver === "smb" ? "SMB2/3" : "Local"}
											</Badge>
										</div>
										<p className="mt-1 truncate font-mono text-[11px] text-slate-500">
											{connection.driver === "smb"
												? `\\\\${connection.host}:${connection.port}\\${connection.share}${connection.basePath ? `\\${connection.basePath.replaceAll("/", "\\")}` : ""}`
												: connectionTarget(connection)}
										</p>

										<div className="mt-4 grid gap-x-6 gap-y-2 border-t border-slate-100 pt-3 text-[11px] sm:grid-cols-3">
											<div>
												<p className="text-slate-400">Account</p>
												<p className="mt-0.5 truncate text-slate-600">
													{connection.username
														? `${connection.domain ? `${connection.domain}\\` : ""}${connection.username}`
														: "Local filesystem"}
												</p>
											</div>
											<div>
												<p className="text-slate-400">Base path</p>
												<p className="mt-0.5 truncate text-slate-600">
													{connection.basePath
														? `/${connection.basePath}`
														: "Share root"}
												</p>
											</div>
											<div>
												<p className="text-slate-400">Last checked</p>
												<p className="mt-0.5 text-slate-600">
													{formatRelative(connection.lastCheckedAt)}
												</p>
											</div>
										</div>

										{connection.status === "offline" && connection.lastError ? (
											<div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] leading-relaxed text-rose-700">
												<AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
												{connection.lastError}
											</div>
										) : null}
									</div>

									<div className="flex shrink-0 flex-wrap items-center gap-1.5">
										<Link
											to="/files"
											search={{ connection: connection.id }}
											className={buttonClass({
												variant: "primary",
												size: "sm",
											})}
										>
											Browse
											<ChevronRight className="h-3.5 w-3.5" />
										</Link>
										<Button
											variant="secondary"
											size="sm"
											onClick={() => handleTest(connection)}
											loading={isTesting}
											title="Test connection"
										>
											{isTesting ? null : <RefreshCw className="h-3.5 w-3.5" />}
											Test
										</Button>
										<Button
											variant="ghost"
											size="icon-sm"
											onClick={() => openEdit(connection)}
											aria-label={`Edit ${connection.name}`}
										>
											<Pencil className="h-3.5 w-3.5" />
										</Button>
										<Button
											variant="danger-ghost"
											size="icon-sm"
											onClick={() => setDeleteTarget(connection)}
											aria-label={`Remove ${connection.name}`}
										>
											<Trash2 className="h-3.5 w-3.5" />
										</Button>
									</div>
								</div>
							</Card>
						);
					})}
				</div>
			)}

			<div className="rounded-xl border border-slate-200/70 bg-white p-4 text-[11px] leading-relaxed text-slate-500">
				<p className="font-medium text-slate-700">A note on service accounts</p>
				<p className="mt-1">
					Use a dedicated account with access only to the shares you intend to
					expose. SMB credentials are encrypted with AES-256-GCM using a key
					stored in your data volume. Traffic between the gateway and the file
					server stays on your network.
				</p>
			</div>

			<ConnectionModal
				open={modalOpen}
				onClose={() => setModalOpen(false)}
				connection={editing}
				onSaved={() => router.invalidate()}
			/>

			<Modal
				open={Boolean(deleteTarget)}
				onClose={() => setDeleteTarget(null)}
				title="Remove this connection?"
				description="Public links created for this connection are deleted too. Files on the SMB server are not touched."
				size="sm"
				footer={
					<>
						<Button variant="ghost" onClick={() => setDeleteTarget(null)}>
							Cancel
						</Button>
						<Button variant="danger" onClick={handleDelete} loading={deleting}>
							Remove connection
						</Button>
					</>
				}
			>
				<p className="text-sm text-slate-600">
					<span className="font-medium text-slate-900">
						{deleteTarget?.name}
					</span>{" "}
					will disappear from the gateway and its links will stop working.
				</p>
			</Modal>
		</div>
	);
}
