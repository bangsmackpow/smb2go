import { createFileRoute, Link } from "@tanstack/react-router";
import {
	Activity,
	ArrowRight,
	ChevronRight,
	Download,
	FolderOpen,
	Globe,
	HardDrive,
	Link2,
	Plus,
	Server,
	ShieldCheck,
	Sparkles,
	Zap,
} from "lucide-react";
import {
	Badge,
	buttonClass,
	Card,
	EmptyState,
	PageHeader,
	StatCard,
} from "#/components/ui";
import { formatRelative, formatTime } from "#/lib/format";
import {
	activityMeta,
	connectionStatusMeta,
	connectionTarget,
} from "#/lib/status";
import { getDashboardFn } from "#/server/connections.functions";

export const Route = createFileRoute("/_app/")({
	loader: async () => getDashboardFn(),
	head: () => ({ meta: [{ title: "Overview · smb2go" }] }),
	component: DashboardPage,
});

function DashboardPage() {
	const data = Route.useLoaderData();
	const connections = data.connections;
	const demoOnly =
		connections.length === 1 && connections[0]?.driver === "local";

	return (
		<div className="space-y-6">
			<PageHeader
				eyebrow="Overview"
				title="Your storage, connected."
				description="The state of your SMB gateway, the links people are using, and what happened recently."
				actions={
					<>
						<Link to="/files" className={buttonClass({ variant: "primary" })}>
							<FolderOpen className="h-4 w-4" />
							Open files
						</Link>
						<Link
							to="/connections"
							className={buttonClass({ variant: "secondary" })}
						>
							<Plus className="h-4 w-4" />
							Add connection
						</Link>
					</>
				}
			/>

			{demoOnly ? (
				<div className="flex flex-col gap-3 rounded-2xl border border-teal-200/70 bg-teal-50/70 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
					<div className="flex items-start gap-3">
						<div className="rounded-lg bg-white p-2 text-teal-700 ring-1 ring-teal-100">
							<Sparkles className="h-4 w-4" />
						</div>
						<div>
							<p className="text-[13px] font-medium text-teal-900">
								You are in the demo library
							</p>
							<p className="text-xs leading-relaxed text-teal-800/80">
								Explore files, previews, and links now. Point the gateway at
								your own SMB share whenever you are ready.
							</p>
						</div>
					</div>
					<Link
						to="/connections"
						className={buttonClass({
							variant: "secondary",
							size: "sm",
							className: "shrink-0 bg-white",
						})}
					>
						Connect SMB storage
						<ArrowRight className="h-3.5 w-3.5" />
					</Link>
				</div>
			) : null}

			<div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
				<StatCard
					label="Connections"
					value={
						<span>
							{data.onlineCount}
							<span className="text-base font-medium text-slate-400">
								{" "}
								/ {data.storageConnections}
							</span>
						</span>
					}
					hint="online right now"
					icon={<Server className="h-4 w-4" />}
				/>
				<StatCard
					label="Shared links"
					value={data.activeShares}
					hint="active public links"
					icon={<Link2 className="h-4 w-4" />}
				/>
				<StatCard
					label="Downloads"
					value={data.downloads}
					hint="in the last 30 days"
					icon={<Download className="h-4 w-4" />}
				/>
				<StatCard
					label="Remote transport"
					value={data.transport.secure ? "TLS" : "HTTP"}
					hint={
						data.transport.quicProxy
							? "HTTP/3 edge configured"
							: "via your TLS proxy"
					}
					icon={<ShieldCheck className="h-4 w-4" />}
				/>
			</div>

			<div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
				<Card>
					<div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
						<div>
							<h2 className="text-sm font-semibold text-slate-900">
								Connections
							</h2>
							<p className="text-xs text-slate-500">
								SMB shares and local folders this gateway can reach.
							</p>
						</div>
						<Link
							to="/connections"
							className={buttonClass({ variant: "ghost", size: "sm" })}
						>
							Manage
							<ArrowRight className="h-3.5 w-3.5" />
						</Link>
					</div>

					{connections.length === 0 ? (
						<EmptyState
							icon={<Server className="h-5 w-5" />}
							title="No connections yet"
							description="Add an SMB host and share to start browsing files."
							action={
								<Link
									to="/connections"
									className={buttonClass({ variant: "primary", size: "sm" })}
								>
									<Plus className="h-3.5 w-3.5" />
									Add connection
								</Link>
							}
						/>
					) : (
						<div className="divide-y divide-slate-100">
							{connections.slice(0, 5).map((connection) => {
								const status = connectionStatusMeta(connection.status);
								return (
									<Link
										key={connection.id}
										to="/files"
										search={{ connection: connection.id }}
										className="group flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/70"
									>
										<div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-500 ring-1 ring-slate-100">
											{connection.driver === "smb" ? (
												<HardDrive className="h-4 w-4" />
											) : (
												<FolderOpen className="h-4 w-4" />
											)}
										</div>
										<div className="min-w-0 flex-1">
											<div className="flex items-center gap-2">
												<p className="truncate text-[13px] font-medium text-slate-900">
													{connection.name}
												</p>
												<Badge tone={status.tone}>{status.label}</Badge>
											</div>
											<p className="truncate text-[11px] text-slate-500">
												{connectionTarget(connection)}
											</p>
										</div>
										<div className="hidden text-right sm:block">
											<p className="text-[11px] text-slate-400">Checked</p>
											<p className="text-[11px] text-slate-500">
												{formatRelative(connection.lastCheckedAt)}
											</p>
										</div>
										<ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-400" />
									</Link>
								);
							})}
						</div>
					)}
				</Card>

				<Card>
					<div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
						<div>
							<h2 className="text-sm font-semibold text-slate-900">
								Recent activity
							</h2>
							<p className="text-xs text-slate-500">
								Audited actions across the gateway.
							</p>
						</div>
						<Link
							to="/activity"
							className={buttonClass({ variant: "ghost", size: "sm" })}
						>
							View all
							<ArrowRight className="h-3.5 w-3.5" />
						</Link>
					</div>
					{data.recentActivity.length === 0 ? (
						<EmptyState
							icon={<Activity className="h-5 w-5" />}
							title="Nothing yet"
							description="Sign-ins, uploads, downloads, and link changes will appear here."
						/>
					) : (
						<div className="divide-y divide-slate-100">
							{data.recentActivity.map((item) => {
								const meta = activityMeta(item.action);
								return (
									<div
										key={item.id}
										className="flex items-start gap-3 px-5 py-3"
									>
										<div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-400 ring-1 ring-slate-100">
											<Activity className="h-3.5 w-3.5" />
										</div>
										<div className="min-w-0 flex-1">
											<p className="text-[12px] leading-snug text-slate-700">
												{item.detail ?? meta.label}
											</p>
											<p className="mt-0.5 text-[11px] text-slate-400">
												{item.userEmail ?? "Public link"} ·{" "}
												{formatTime(item.createdAt)}
											</p>
										</div>
									</div>
								);
							})}
						</div>
					)}
				</Card>
			</div>

			<div className="grid gap-5 lg:grid-cols-2">
				<Card>
					<div className="border-b border-slate-100 px-5 py-4">
						<h2 className="text-sm font-semibold text-slate-900">
							Remote transport
						</h2>
						<p className="text-xs text-slate-500">
							How browsers reach this gateway.
						</p>
					</div>
					<div className="space-y-3 px-5 py-4">
						<TransportRow
							icon={<ShieldCheck className="h-4 w-4" />}
							label="Browser to gateway"
							value={
								data.transport.secure
									? `TLS active · ${data.transport.httpVersion}`
									: "Unencrypted HTTP"
							}
							tone={data.transport.secure ? "success" : "warning"}
							badge={data.transport.secure ? "Encrypted" : "No TLS"}
						/>
						<TransportRow
							icon={<Zap className="h-4 w-4" />}
							label="HTTP/3 (QUIC)"
							value={
								data.transport.quicProxy
									? data.transport.quicProxy
									: "Terminated by your reverse proxy"
							}
							tone={data.transport.quicProxy ? "success" : "teal"}
							badge={data.transport.quicProxy ? "Active" : "Proxy"}
						/>
						<TransportRow
							icon={<Globe className="h-4 w-4" />}
							label="Public address"
							value={
								data.transport.publicUrl ??
								data.transport.host ??
								"Not configured"
							}
							tone="outline"
							badge={data.transport.publicUrl ? "Set" : "Local"}
						/>
						{!data.transport.secure ? (
							<p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
								This gateway is serving plain HTTP. Add a TLS-terminating proxy
								before exposing it outside your network.
							</p>
						) : null}
					</div>
				</Card>

				<Card>
					<div className="border-b border-slate-100 px-5 py-4">
						<h2 className="text-sm font-semibold text-slate-900">
							How a request flows
						</h2>
						<p className="text-xs text-slate-500">
							Nothing is copied into a third-party cloud.
						</p>
					</div>
					<div className="px-5 py-4">
						<div className="space-y-2">
							{[
								{
									icon: Globe,
									title: "Browser",
									detail: "Authenticated session over HTTPS",
								},
								{
									icon: ShieldCheck,
									title: "Gateway",
									detail: "This Docker container, inside your network",
								},
								{
									icon: HardDrive,
									title: "SMB share",
									detail: "SMB2/3 with a scoped service account",
								},
							].map((step, index, array) => (
								<div key={step.title}>
									<div className="flex items-center gap-3 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5">
										<step.icon className="h-4 w-4 text-teal-700" />
										<div>
											<p className="text-[12px] font-medium text-slate-800">
												{step.title}
											</p>
											<p className="text-[11px] text-slate-500">
												{step.detail}
											</p>
										</div>
									</div>
									{index < array.length - 1 ? (
										<div className="ml-[26px] h-2 border-l border-dashed border-slate-200" />
									) : null}
								</div>
							))}
						</div>
					</div>
					<div className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-400">
						Requests go browser → gateway → SMB. Nothing is copied into a
						third-party cloud.
					</div>
				</Card>
			</div>
		</div>
	);
}

function TransportRow({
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
		<div className="flex items-center gap-3">
			<span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-400 ring-1 ring-slate-100">
				{icon}
			</span>
			<div className="min-w-0 flex-1">
				<p className="text-[12px] font-medium text-slate-800">{label}</p>
				<p className="truncate text-[11px] text-slate-500">{value}</p>
			</div>
			<Badge tone={tone}>{badge}</Badge>
		</div>
	);
}
