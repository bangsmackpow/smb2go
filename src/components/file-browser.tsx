import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import {
	AlertCircle,
	AlertTriangle,
	ArrowDownToLine,
	Check,
	ChevronDown,
	ChevronRight,
	FolderOpen,
	FolderPlus,
	Grid2X2,
	HardDrive,
	Link2,
	List,
	MoreHorizontal,
	Pencil,
	RefreshCw,
	Search,
	Server,
	Trash2,
	Upload,
	X,
} from "lucide-react";
import {
	type DragEvent,
	type ReactNode,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { formatBytes, formatDate, formatDateTime } from "#/lib/format";
import type { ConnectionSummary, FileEntry, FileListing } from "#/lib/types";
import { fileRawUrl } from "#/lib/urls";
import { cn } from "#/lib/utils";
import {
	createFolderFn,
	deleteEntryFn,
	renameEntryFn,
} from "#/server/files.functions";
import { FileGlyph } from "./file-icon";
import { PreviewModal } from "./preview-modal";
import { ShareModal } from "./share-modal";
import {
	Badge,
	Button,
	buttonClass,
	Card,
	EmptyState,
	Field,
	Input,
	Modal,
	Spinner,
	toast,
} from "./ui";

type SortKey = "name" | "size" | "modified";
type ViewMode = "list" | "grid";

interface UploadItem {
	id: string;
	name: string;
	progress: number;
	status: "uploading" | "done" | "error";
	error?: string;
}

function joinPath(base: string, name: string): string {
	return base ? `${base}/${name}` : name;
}

export function FileBrowser({
	connections,
	listing,
	connectionId,
	path,
	error,
}: {
	connections: ConnectionSummary[];
	listing: FileListing | null;
	connectionId: string;
	path: string;
	error: string | null;
}) {
	const router = useRouter();
	const navigate = useNavigate({ from: "/files" });
	const isLoading = useRouterState({ select: (state) => state.isLoading });
	const fileInputRef = useRef<HTMLInputElement>(null);

	const [search, setSearch] = useState("");
	const [view, setView] = useState<ViewMode>("list");
	const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({
		key: "name",
		dir: 1,
	});
	const [preview, setPreview] = useState<FileEntry | null>(null);
	const [shareTarget, setShareTarget] = useState<FileEntry | null>(null);
	const [renameTarget, setRenameTarget] = useState<FileEntry | null>(null);
	const [renameValue, setRenameValue] = useState("");
	const [deleteTarget, setDeleteTarget] = useState<FileEntry | null>(null);
	const [newFolderOpen, setNewFolderOpen] = useState(false);
	const [folderName, setFolderName] = useState("");
	const [busy, setBusy] = useState(false);
	const [dragging, setDragging] = useState(false);
	const [uploads, setUploads] = useState<UploadItem[]>([]);
	const dragCounter = useRef(0);

	const activeConnection =
		connections.find((connection) => connection.id === connectionId) ??
		connections[0];
	const currentPath = listing?.path ?? path ?? "";
	const entries = listing?.entries ?? [];

	useEffect(() => {
		try {
			const stored = window.localStorage.getItem("smb2go:files:view");
			if (stored === "grid") setView("grid");
		} catch {
			// Ignore storage failures.
		}
	}, []);

	// biome-ignore lint/correctness/useExhaustiveDependencies: reset the filter when the folder changes
	useEffect(() => {
		setSearch("");
	}, [connectionId, currentPath]);

	const filtered = useMemo(() => {
		const term = search.trim().toLowerCase();
		const visible = term
			? entries.filter((entry) => entry.name.toLowerCase().includes(term))
			: entries;
		return [...visible].sort((a, b) => {
			if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
			let comparison = 0;
			if (sort.key === "name")
				comparison = a.name.localeCompare(b.name, undefined, { numeric: true });
			if (sort.key === "size") comparison = (a.size ?? -1) - (b.size ?? -1);
			if (sort.key === "modified") {
				comparison =
					new Date(a.modifiedAt ?? 0).getTime() -
					new Date(b.modifiedAt ?? 0).getTime();
			}
			return comparison * sort.dir;
		});
	}, [entries, search, sort]);

	const folderCount = entries.filter((entry) => entry.type === "dir").length;
	const fileCount = entries.length - folderCount;

	function go(nextConnection: string, nextPath: string) {
		navigate({
			search: { connection: nextConnection, path: nextPath || undefined },
		});
	}

	function openEntry(entry: FileEntry) {
		if (entry.type === "dir") {
			go(connectionId, entry.path);
		} else {
			setPreview(entry);
		}
	}

	function changeView(next: ViewMode) {
		setView(next);
		try {
			window.localStorage.setItem("smb2go:files:view", next);
		} catch {
			// Ignore storage failures.
		}
	}

	async function refresh() {
		await router.invalidate();
	}

	async function handleNewFolder(event: React.FormEvent) {
		event.preventDefault();
		if (!listing) return;
		setBusy(true);
		try {
			const result = await createFolderFn({
				data: { connectionId, parent: currentPath, name: folderName },
			});
			if (!result.ok) {
				toast.error("Could not create folder", result.error);
				return;
			}
			toast.success("Folder created", folderName);
			setNewFolderOpen(false);
			setFolderName("");
			await refresh();
		} catch {
			toast.error("Could not create folder", "Try again.");
		} finally {
			setBusy(false);
		}
	}

	async function handleRename(event: React.FormEvent) {
		event.preventDefault();
		if (!renameTarget) return;
		setBusy(true);
		try {
			const result = await renameEntryFn({
				data: { connectionId, path: renameTarget.path, name: renameValue },
			});
			if (!result.ok) {
				toast.error("Could not rename", result.error);
				return;
			}
			toast.success("Renamed", `${renameTarget.name} → ${renameValue}`);
			setRenameTarget(null);
			await refresh();
		} catch {
			toast.error("Could not rename", "Try again.");
		} finally {
			setBusy(false);
		}
	}

	async function handleDelete() {
		if (!deleteTarget) return;
		setBusy(true);
		try {
			const result = await deleteEntryFn({
				data: {
					connectionId,
					path: deleteTarget.path,
					isDirectory: deleteTarget.type === "dir",
				},
			});
			if (!result.ok) {
				toast.error("Could not delete", result.error);
				return;
			}
			toast.success("Deleted", deleteTarget.name);
			setDeleteTarget(null);
			await refresh();
		} catch {
			toast.error("Could not delete", "Try again.");
		} finally {
			setBusy(false);
		}
	}

	function updateUpload(id: string, patch: Partial<UploadItem>) {
		setUploads((current) =>
			current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
		);
	}

	function uploadOne(
		file: File,
		id: string,
	): Promise<{ ok: boolean; error?: string }> {
		return new Promise((resolve) => {
			const xhr = new XMLHttpRequest();
			xhr.open(
				"PUT",
				fileRawUrl(connectionId, joinPath(currentPath, file.name)),
			);
			xhr.setRequestHeader(
				"Content-Type",
				file.type || "application/octet-stream",
			);
			xhr.upload.onprogress = (event) => {
				if (!event.lengthComputable) return;
				updateUpload(id, {
					progress: Math.round((event.loaded / event.total) * 100),
				});
			};
			xhr.onload = () => {
				if (xhr.status >= 200 && xhr.status < 300) {
					updateUpload(id, { progress: 100, status: "done" });
					resolve({ ok: true });
					return;
				}
				let message = "Upload failed.";
				try {
					const parsed = JSON.parse(xhr.responseText) as { error?: string };
					if (parsed.error) message = parsed.error;
				} catch {
					// Keep the generic message.
				}
				updateUpload(id, { status: "error", error: message });
				resolve({ ok: false, error: message });
			};
			xhr.onerror = () => {
				updateUpload(id, { status: "error", error: "Network error." });
				resolve({ ok: false, error: "Network error." });
			};
			xhr.send(file);
		});
	}

	async function uploadFiles(fileList: File[]) {
		if (!listing || fileList.length === 0) return;

		const accepted: File[] = [];
		for (const file of fileList) {
			const existing = entries.find((entry) => entry.name === file.name);
			if (existing) {
				if (existing.type === "dir") {
					toast.error(
						"Name already taken",
						`A folder named “${file.name}” exists here.`,
					);
					continue;
				}
				if (!window.confirm(`Overwrite “${file.name}”?`)) continue;
			}
			accepted.push(file);
		}
		if (accepted.length === 0) return;

		const items: UploadItem[] = accepted.map((file) => ({
			id: crypto.randomUUID(),
			name: file.name,
			progress: 0,
			status: "uploading",
		}));
		setUploads((current) => [...items, ...current].slice(0, 8));

		let succeeded = 0;
		let failed = 0;
		for (let index = 0; index < accepted.length; index += 1) {
			const result = await uploadOne(accepted[index], items[index].id);
			if (result.ok) succeeded += 1;
			else failed += 1;
		}

		await refresh();
		if (succeeded > 0) {
			toast.success(
				`Uploaded ${succeeded} ${succeeded === 1 ? "file" : "files"}`,
				failed > 0 ? `${failed} failed.` : undefined,
			);
		}
		if (succeeded === 0 && failed > 0) {
			toast.error("Uploads failed", "Check the file names and try again.");
		}
		window.setTimeout(() => {
			setUploads((current) =>
				current.filter((item) => item.status === "uploading"),
			);
		}, 8000);
	}

	function onDrop(event: DragEvent<HTMLDivElement>) {
		event.preventDefault();
		dragCounter.current = 0;
		setDragging(false);
		if (event.dataTransfer.files.length > 0) {
			void uploadFiles(Array.from(event.dataTransfer.files));
		}
	}

	function toggleSort(key: SortKey) {
		setSort((current) =>
			current.key === key
				? { key, dir: current.dir === 1 ? -1 : 1 }
				: { key, dir: 1 },
		);
	}

	const segments = currentPath ? currentPath.split("/") : [];

	return (
		<div className="space-y-4">
			<Card
				className="relative"
				onDragEnter={(event) => {
					event.preventDefault();
					dragCounter.current += 1;
					setDragging(true);
				}}
				onDragOver={(event) => event.preventDefault()}
				onDragLeave={(event) => {
					event.preventDefault();
					dragCounter.current = Math.max(0, dragCounter.current - 1);
					if (dragCounter.current === 0) setDragging(false);
				}}
				onDrop={onDrop}
			>
				{dragging ? (
					<div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-teal-500 bg-teal-50/85 backdrop-blur-[1px]">
						<Upload className="h-7 w-7 text-teal-700" />
						<p className="mt-2 text-sm font-medium text-teal-900">
							Drop files to upload
						</p>
						<p className="text-xs text-teal-700">
							They land in {currentPath ? `/${currentPath}` : "the share root"}
						</p>
					</div>
				) : null}

				<div className="space-y-3 border-b border-slate-100 p-3.5 sm:p-4">
					<div className="flex flex-wrap items-center gap-2">
						{connections.length > 1 ? (
							<div
								className={cn(
									"relative",
									segments.length > 0 && "hidden sm:block",
								)}
							>
								<HardDrive className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
								<ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
								<select
									aria-label="Connection"
									className="h-9 max-w-[190px] appearance-none rounded-lg border border-slate-200 bg-white pl-8 pr-7 text-xs font-medium text-slate-700 outline-none transition hover:bg-slate-50 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
									value={activeConnection?.id ?? ""}
									onChange={(event) => go(event.target.value, "")}
								>
									{connections.map((connection) => (
										<option key={connection.id} value={connection.id}>
											{connection.name}
										</option>
									))}
								</select>
							</div>
						) : (
							<div
								className={cn(
									"h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700",
									segments.length > 0 ? "hidden sm:flex" : "flex",
								)}
							>
								<HardDrive className="h-3.5 w-3.5 text-slate-400" />
								<span className="max-w-[160px] truncate">
									{activeConnection?.name ?? "Storage"}
								</span>
								{activeConnection ? (
									<Badge
										tone={
											activeConnection.driver === "smb" ? "outline" : "neutral"
										}
									>
										{activeConnection.driver === "smb" ? "SMB" : "Local"}
									</Badge>
								) : null}
							</div>
						)}

						<div className="hidden h-4 w-px bg-slate-200 sm:block" />

						<nav
							className={cn(
								"min-w-0 flex-1 items-center gap-0.5 overflow-x-auto scrollbar-thin",
								segments.length > 0 ? "flex" : "hidden",
							)}
							aria-label="Breadcrumb"
						>
							<button
								type="button"
								onClick={() => go(connectionId, "")}
								className={cn(
									"shrink-0 rounded px-1.5 py-1 text-xs font-medium transition-colors hover:bg-slate-100",
									segments.length === 0 ? "text-slate-900" : "text-slate-500",
								)}
							>
								{activeConnection?.name ?? "Root"}
							</button>
							{segments.map((segment, index) => {
								const target = segments.slice(0, index + 1).join("/");
								const isLast = index === segments.length - 1;
								return (
									<span
										key={target}
										className="flex shrink-0 items-center gap-0.5"
									>
										<ChevronRight className="h-3.5 w-3.5 text-slate-300" />
										<button
											type="button"
											onClick={() => go(connectionId, target)}
											className={cn(
												"rounded px-1.5 py-1 text-xs font-medium transition-colors hover:bg-slate-100",
												isLast ? "text-slate-900" : "text-slate-500",
											)}
										>
											{segment}
										</button>
									</span>
								);
							})}
						</nav>

						<div className="ml-auto flex items-center gap-1.5">
							<Button
								variant="ghost"
								size="icon-sm"
								onClick={refresh}
								disabled={isLoading}
								aria-label="Refresh"
							>
								{isLoading ? (
									<Spinner className="h-3.5 w-3.5" />
								) : (
									<RefreshCw className="h-3.5 w-3.5" />
								)}
							</Button>
							<div className="flex items-center rounded-lg bg-slate-100 p-0.5">
								<button
									type="button"
									onClick={() => changeView("list")}
									aria-label="List view"
									aria-pressed={view === "list"}
									className={cn(
										"rounded-md p-1.5 transition",
										view === "list"
											? "bg-white text-slate-700 shadow-sm"
											: "text-slate-400 hover:text-slate-600",
									)}
								>
									<List className="h-3.5 w-3.5" />
								</button>
								<button
									type="button"
									onClick={() => changeView("grid")}
									aria-label="Grid view"
									aria-pressed={view === "grid"}
									className={cn(
										"rounded-md p-1.5 transition",
										view === "grid"
											? "bg-white text-slate-700 shadow-sm"
											: "text-slate-400 hover:text-slate-600",
									)}
								>
									<Grid2X2 className="h-3.5 w-3.5" />
								</button>
							</div>
						</div>
					</div>

					<div className="flex flex-wrap items-center gap-2">
						<div className="relative min-w-[180px] flex-1 sm:max-w-xs">
							<Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
							<Input
								value={search}
								onChange={(event) => setSearch(event.target.value)}
								placeholder="Filter this folder"
								className="h-9 pl-8 text-xs"
								aria-label="Filter this folder"
							/>
						</div>
						<div className="ml-auto flex items-center gap-2">
							<Button
								variant="secondary"
								size="sm"
								onClick={() => setNewFolderOpen(true)}
								disabled={!listing}
							>
								<FolderPlus className="h-3.5 w-3.5" />
								New folder
							</Button>
							<Button
								variant="primary"
								size="sm"
								onClick={() => fileInputRef.current?.click()}
								disabled={!listing}
							>
								<Upload className="h-3.5 w-3.5" />
								Upload
							</Button>
							<input
								ref={fileInputRef}
								type="file"
								multiple
								className="hidden"
								onChange={(event) => {
									if (event.target.files)
										void uploadFiles(Array.from(event.target.files));
									event.target.value = "";
								}}
							/>
						</div>
					</div>
				</div>

				{error ? (
					<EmptyState
						icon={<AlertTriangle className="h-5 w-5 text-rose-500" />}
						title="Could not open this folder"
						description={error}
						action={
							<div className="flex items-center gap-2">
								<Button variant="secondary" size="sm" onClick={refresh}>
									Try again
								</Button>
								<a
									href="/connections"
									className={buttonClass({ variant: "ghost", size: "sm" })}
								>
									Manage connections
								</a>
							</div>
						}
					/>
				) : filtered.length === 0 ? (
					<EmptyState
						icon={<FolderOpen className="h-5 w-5" />}
						title={
							search ? "No matches in this folder" : "This folder is empty"
						}
						description={
							search
								? `Nothing here matches “${search}”. Filters only apply to the folder you are viewing.`
								: "Upload files or create a folder to get started."
						}
						action={
							search ? (
								<Button
									variant="secondary"
									size="sm"
									onClick={() => setSearch("")}
								>
									Clear filter
								</Button>
							) : (
								<Button
									variant="secondary"
									size="sm"
									onClick={() => fileInputRef.current?.click()}
								>
									<Upload className="h-3.5 w-3.5" />
									Upload a file
								</Button>
							)
						}
					/>
				) : view === "grid" ? (
					<div className="grid grid-cols-2 gap-3 p-3.5 sm:grid-cols-3 sm:p-4 lg:grid-cols-4">
						{filtered.map((entry) => (
							<div
								key={entry.path}
								className="group relative rounded-xl border border-slate-200/80 bg-white transition hover:border-slate-300 hover:bg-slate-50/60"
							>
								<button
									type="button"
									aria-label={`Open ${entry.name}`}
									onClick={() => openEntry(entry)}
									className="absolute inset-0 z-0 rounded-xl"
								/>
								<div className="pointer-events-none relative z-10 p-3">
									<div className="flex items-start justify-between gap-1">
										<div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-50 ring-1 ring-slate-100">
											<FileGlyph
												name={entry.name}
												type={entry.type}
												className="h-5 w-5"
											/>
										</div>
										<div className="pointer-events-auto">
											<RowMenu
												items={[
													entry.type === "dir"
														? {
																label: "Open",
																icon: <FolderOpen className="h-3.5 w-3.5" />,
																onSelect: () => openEntry(entry),
															}
														: {
																label: "Preview",
																icon: <Search className="h-3.5 w-3.5" />,
																onSelect: () => setPreview(entry),
															},
													{
														label: "Share",
														icon: <Link2 className="h-3.5 w-3.5" />,
														onSelect: () => setShareTarget(entry),
													},
													{
														label: "Rename",
														icon: <Pencil className="h-3.5 w-3.5" />,
														onSelect: () => {
															setRenameValue(entry.name);
															setRenameTarget(entry);
														},
													},
													{
														label: "Delete",
														icon: <Trash2 className="h-3.5 w-3.5" />,
														tone: "danger",
														onSelect: () => setDeleteTarget(entry),
													},
												]}
											/>
										</div>
									</div>
									<p className="mt-3 truncate text-[12px] font-medium text-slate-800">
										{entry.name}
									</p>
									<p className="mt-0.5 truncate text-[11px] text-slate-400">
										{entry.type === "dir" ? "Folder" : formatBytes(entry.size)}
									</p>
								</div>
							</div>
						))}
					</div>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full border-collapse text-left">
							<thead>
								<tr className="border-b border-slate-100">
									<SortHeader
										label="Name"
										sortKey="name"
										sort={sort}
										onSort={toggleSort}
										className="pl-4 sm:pl-5"
									/>
									<SortHeader
										label="Size"
										sortKey="size"
										sort={sort}
										onSort={toggleSort}
										className="hidden w-24 pr-6 sm:table-cell"
										align="right"
									/>
									<SortHeader
										label="Modified"
										sortKey="modified"
										sort={sort}
										onSort={toggleSort}
										className="hidden w-32 pr-3 md:table-cell"
									/>
									<th className="w-24 pr-3 sm:pr-4" />
								</tr>
							</thead>
							<tbody>
								{filtered.map((entry) => (
									<tr
										key={entry.path}
										className="group border-b border-slate-100 last:border-0 hover:bg-slate-50/70"
									>
										<td className="py-1.5 pl-4 sm:pl-5">
											<button
												type="button"
												className="flex w-full items-center gap-2.5 rounded-md py-1 text-left"
												onClick={(event) => {
													event.stopPropagation();
													openEntry(entry);
												}}
											>
												<FileGlyph name={entry.name} type={entry.type} />
												<span className="min-w-0 flex-1 truncate text-[13px] font-medium text-slate-800">
													{entry.name}
												</span>
												{entry.type === "dir" ? (
													<ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300 opacity-0 transition group-hover:opacity-100" />
												) : null}
											</button>
										</td>
										<td className="hidden py-1.5 pr-3 text-right text-[12px] tabular-nums text-slate-500 sm:table-cell">
											{entry.type === "dir" ? "—" : formatBytes(entry.size)}
										</td>
										<td
											className="hidden py-1.5 pr-3 text-[12px] text-slate-500 md:table-cell"
											title={formatDateTime(entry.modifiedAt)}
										>
											{formatDate(entry.modifiedAt)}
										</td>
										<td className="py-1.5 pr-3 sm:pr-4">
											<div className="flex items-center justify-end gap-0.5 sm:opacity-0 sm:transition sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
												{entry.type === "file" ? (
													<a
														href={fileRawUrl(connectionId, entry.path, {
															download: true,
														})}
														download
														className={buttonClass({
															variant: "ghost",
															size: "icon-xs",
														})}
														aria-label={`Download ${entry.name}`}
														title="Download"
													>
														<ArrowDownToLine className="h-3.5 w-3.5" />
													</a>
												) : null}
												<Button
													variant="ghost"
													size="icon-xs"
													onClick={() => setShareTarget(entry)}
													aria-label={`Share ${entry.name}`}
													title="Share"
												>
													<Link2 className="h-3.5 w-3.5" />
												</Button>
												<RowMenu
													items={[
														entry.type === "dir"
															? {
																	label: "Open",
																	icon: <FolderOpen className="h-3.5 w-3.5" />,
																	onSelect: () => openEntry(entry),
																}
															: {
																	label: "Preview",
																	icon: <Search className="h-3.5 w-3.5" />,
																	onSelect: () => setPreview(entry),
																},
														{
															label: "Share",
															icon: <Link2 className="h-3.5 w-3.5" />,
															onSelect: () => setShareTarget(entry),
														},
														{
															label: "Rename",
															icon: <Pencil className="h-3.5 w-3.5" />,
															onSelect: () => {
																setRenameValue(entry.name);
																setRenameTarget(entry);
															},
														},
														{
															label: "Delete",
															icon: <Trash2 className="h-3.5 w-3.5" />,
															tone: "danger",
															onSelect: () => setDeleteTarget(entry),
														},
													]}
												/>
											</div>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}

				{!error && listing ? (
					<div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-400 sm:px-5">
						<span>
							{filtered.length === entries.length
								? `${entries.length} ${entries.length === 1 ? "item" : "items"}`
								: `${filtered.length} of ${entries.length} items`}
							<span className="text-slate-300"> · </span>
							{folderCount} {folderCount === 1 ? "folder" : "folders"}
							<span className="text-slate-300"> · </span>
							{fileCount} {fileCount === 1 ? "file" : "files"}
						</span>
						<span className="truncate font-mono">/{currentPath}</span>
					</div>
				) : null}
			</Card>

			{connections.length > 1 ? (
				<p className="flex items-center gap-1.5 text-[11px] text-slate-400">
					<Server className="h-3 w-3" />
					Switching connections starts at the share root.
				</p>
			) : null}

			<PreviewModal
				open={Boolean(preview)}
				onClose={() => setPreview(null)}
				connectionId={connectionId}
				entry={preview}
				onShare={() => {
					if (preview) {
						setShareTarget(preview);
						setPreview(null);
					}
				}}
			/>

			<ShareModal
				open={Boolean(shareTarget)}
				onClose={() => setShareTarget(null)}
				connectionId={connectionId}
				entry={shareTarget}
			/>

			<Modal
				open={newFolderOpen}
				onClose={() => setNewFolderOpen(false)}
				title="New folder"
				description={
					currentPath
						? `Create a folder inside /${currentPath}.`
						: "Create a folder at the share root."
				}
				footer={
					<>
						<Button variant="ghost" onClick={() => setNewFolderOpen(false)}>
							Cancel
						</Button>
						<Button
							type="submit"
							form="new-folder-form"
							variant="primary"
							loading={busy}
						>
							Create folder
						</Button>
					</>
				}
			>
				<form id="new-folder-form" onSubmit={handleNewFolder}>
					<Field label="Folder name" htmlFor="new-folder-name">
						<Input
							id="new-folder-name"
							autoFocus
							value={folderName}
							onChange={(event) => setFolderName(event.target.value)}
							placeholder="Project files"
							required
							maxLength={255}
						/>
					</Field>
				</form>
			</Modal>

			<Modal
				open={Boolean(renameTarget)}
				onClose={() => setRenameTarget(null)}
				title="Rename"
				description="The item keeps its contents and permissions. Existing links are updated automatically."
				footer={
					<>
						<Button variant="ghost" onClick={() => setRenameTarget(null)}>
							Cancel
						</Button>
						<Button
							type="submit"
							form="rename-form"
							variant="primary"
							loading={busy}
						>
							Save name
						</Button>
					</>
				}
			>
				<form id="rename-form" onSubmit={handleRename}>
					<Field label="New name" htmlFor="rename-value">
						<Input
							id="rename-value"
							autoFocus
							value={renameValue}
							onChange={(event) => setRenameValue(event.target.value)}
							required
							maxLength={255}
						/>
					</Field>
				</form>
			</Modal>

			<Modal
				open={Boolean(deleteTarget)}
				onClose={() => setDeleteTarget(null)}
				title={`Delete ${deleteTarget?.type === "dir" ? "folder" : "file"}?`}
				description="This removes the item from the SMB share. It cannot be undone from this app."
				size="sm"
				footer={
					<>
						<Button variant="ghost" onClick={() => setDeleteTarget(null)}>
							Cancel
						</Button>
						<Button variant="danger" onClick={handleDelete} loading={busy}>
							Delete
						</Button>
					</>
				}
			>
				<p className="text-sm leading-relaxed text-slate-600">
					<span className="font-medium text-slate-900">
						{deleteTarget?.name}
					</span>
					{deleteTarget?.type === "dir"
						? " and everything inside it will be deleted, including any links to those items."
						: " will be deleted, and its public links will stop working."}
				</p>
			</Modal>

			{uploads.length > 0 ? (
				<div className="fixed bottom-5 left-5 z-40 w-[min(340px,calc(100vw-2.5rem))] overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-[0_12px_32px_-12px_rgba(15,23,42,0.22)]">
					<div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
						<div className="flex items-center gap-2 text-[12px] font-medium text-slate-800">
							<Upload className="h-3.5 w-3.5 text-slate-400" />
							Uploads
							<span className="text-[11px] font-normal text-slate-400">
								{uploads.filter((item) => item.status === "uploading").length}{" "}
								active
							</span>
						</div>
						<button
							type="button"
							className="rounded p-0.5 text-slate-400 hover:text-slate-600"
							onClick={() => setUploads([])}
							aria-label="Hide uploads"
						>
							<X className="h-3.5 w-3.5" />
						</button>
					</div>
					<div className="max-h-56 divide-y divide-slate-100 overflow-auto scrollbar-thin">
						{uploads.map((item) => (
							<div key={item.id} className="px-3.5 py-2.5">
								<div className="flex items-center gap-2">
									<p className="min-w-0 flex-1 truncate text-[11px] text-slate-700">
										{item.name}
									</p>
									{item.status === "done" ? (
										<Check className="h-3.5 w-3.5 text-emerald-600" />
									) : item.status === "error" ? (
										<AlertCircle className="h-3.5 w-3.5 text-rose-500" />
									) : (
										<span className="text-[10px] tabular-nums text-slate-400">
											{item.progress}%
										</span>
									)}
								</div>
								{item.status === "uploading" ? (
									<div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-100">
										<div
											className="h-full rounded-full bg-teal-600 transition-[width]"
											style={{ width: `${Math.max(4, item.progress)}%` }}
										/>
									</div>
								) : item.status === "error" ? (
									<p className="mt-0.5 truncate text-[10px] text-rose-600">
										{item.error}
									</p>
								) : null}
							</div>
						))}
					</div>
				</div>
			) : null}
		</div>
	);
}

function SortHeader({
	label,
	sortKey,
	sort,
	onSort,
	className,
	align,
}: {
	label: string;
	sortKey: SortKey;
	sort: { key: SortKey; dir: 1 | -1 };
	onSort: (key: SortKey) => void;
	className?: string;
	align?: "right";
}) {
	return (
		<th
			className={cn(
				"pb-2 pt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400",
				className,
			)}
		>
			<button
				type="button"
				onClick={() => onSort(sortKey)}
				className={cn(
					"inline-flex items-center gap-1 transition-colors hover:text-slate-600",
					align === "right" ? "w-full justify-end" : "",
					sort.key === sortKey ? "text-slate-600" : "",
				)}
			>
				{label}
				{sort.key === sortKey ? (
					<ChevronDown
						className={cn(
							"h-3 w-3 transition-transform",
							sort.dir === -1 ? "rotate-180" : "",
						)}
					/>
				) : null}
			</button>
		</th>
	);
}

function RowMenu({
	items,
}: {
	items: {
		label: string;
		icon: ReactNode;
		onSelect: () => void;
		tone?: "danger";
	}[];
}) {
	const [open, setOpen] = useState(false);
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!open) return;
		const onPointer = (event: MouseEvent) => {
			if (!ref.current?.contains(event.target as Node)) setOpen(false);
		};
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") setOpen(false);
		};
		document.addEventListener("mousedown", onPointer);
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("mousedown", onPointer);
			document.removeEventListener("keydown", onKey);
		};
	}, [open]);

	return (
		<div ref={ref} className="relative">
			<Button
				variant="ghost"
				size="icon-xs"
				aria-label="More actions"
				onClick={(event) => {
					event.stopPropagation();
					setOpen((value) => !value);
				}}
			>
				<MoreHorizontal className="h-3.5 w-3.5" />
			</Button>
			{open ? (
				<div className="absolute right-0 top-full z-30 mt-1 w-44 overflow-hidden rounded-xl border border-slate-200/80 bg-white py-1 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.22)] pop-in">
					{items.map((item) => (
						<button
							key={item.label}
							type="button"
							onClick={(event) => {
								event.stopPropagation();
								setOpen(false);
								item.onSelect();
							}}
							className={cn(
								"flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] transition-colors hover:bg-slate-50",
								item.tone === "danger"
									? "text-rose-600 hover:bg-rose-50"
									: "text-slate-700",
							)}
						>
							{item.icon}
							{item.label}
						</button>
					))}
				</div>
			) : null}
		</div>
	);
}
