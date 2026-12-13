import { createFileRoute } from "@tanstack/react-router";
import { Activity } from "lucide-react";
import { useState } from "react";
import { Badge, Card, EmptyState, PageHeader } from "#/components/ui";
import { formatDateTime } from "#/lib/format";
import { type ActivityGroup, activityMeta } from "#/lib/status";
import { listActivityFn } from "#/server/connections.functions";

export const Route = createFileRoute("/_app/activity")({
	loader: async () => listActivityFn({ data: { limit: 200 } }),
	head: () => ({ meta: [{ title: "Activity · better owncloud" }] }),
	component: ActivityPage,
});

const GROUPS: { value: "all" | ActivityGroup; label: string }[] = [
	{ value: "all", label: "All activity" },
	{ value: "files", label: "Files" },
	{ value: "shares", label: "Links" },
	{ value: "connections", label: "Connections" },
	{ value: "signins", label: "Sign-ins" },
	{ value: "settings", label: "Settings" },
];

function ActivityPage() {
	const items = Route.useLoaderData();
	const [group, setGroup] = useState<"all" | ActivityGroup>("all");

	const visible = items.filter(
		(item) => group === "all" || activityMeta(item.action).group === group,
	);

	return (
		<div className="space-y-5">
			<PageHeader
				eyebrow="Workspace"
				title="Activity"
				description="An audit trail of sign-ins, file changes, link access, and connection edits on this gateway."
			/>

			<div className="flex flex-wrap items-center gap-1.5">
				{GROUPS.map((option) => (
					<button
						key={option.value}
						type="button"
						onClick={() => setGroup(option.value)}
						className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors ${
							group === option.value
								? "bg-slate-900 text-white"
								: "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
						}`}
					>
						{option.label}
						<span
							className={
								group === option.value ? "text-slate-300" : "text-slate-400"
							}
						>
							{option.value === "all"
								? items.length
								: items.filter(
										(item) => activityMeta(item.action).group === option.value,
									).length}
						</span>
					</button>
				))}
			</div>

			<Card>
				{visible.length === 0 ? (
					<EmptyState
						icon={<Activity className="h-5 w-5" />}
						title={
							items.length === 0 ? "No activity yet" : "Nothing in this view"
						}
						description={
							items.length === 0
								? "Start by browsing a connection, uploading a file, or creating a link."
								: "Choose another activity group to see more."
						}
					/>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full min-w-[680px] border-collapse text-left">
							<thead>
								<tr className="border-b border-slate-100">
									<th className="w-36 pb-2 pl-5 pt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
										Action
									</th>
									<th className="pb-2 pt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
										Detail
									</th>
									<th className="hidden w-44 pb-2 pt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 md:table-cell">
										Actor
									</th>
									<th className="w-48 pb-2 pr-5 pt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
										When
									</th>
								</tr>
							</thead>
							<tbody>
								{visible.map((item) => {
									const meta = activityMeta(item.action);
									return (
										<tr
											key={item.id}
											className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60"
										>
											<td className="py-2.5 pl-5">
												<Badge tone={meta.tone}>{meta.label}</Badge>
											</td>
											<td className="py-2.5 pr-3">
												<p className="text-[12px] leading-snug text-slate-700">
													{item.detail ?? meta.label}
												</p>
												{item.connectionName || item.path ? (
													<p className="mt-0.5 truncate text-[11px] text-slate-400">
														{item.connectionName}
														{item.path ? ` · /${item.path}` : ""}
													</p>
												) : null}
											</td>
											<td className="hidden py-2.5 pr-3 text-[11px] text-slate-500 md:table-cell">
												{item.userEmail ?? "Public link"}
											</td>
											<td className="py-2.5 pr-5 text-[11px] text-slate-500">
												{formatDateTime(item.createdAt)}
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
				Showing the {items.length} most recent events. The log is stored in the
				gateway database and includes public link downloads.
			</p>
		</div>
	);
}
