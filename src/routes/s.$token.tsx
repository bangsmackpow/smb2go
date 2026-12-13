import {
	createFileRoute,
	Link,
	useNavigate,
	useRouter,
} from "@tanstack/react-router";
import {
	AlertTriangle,
	ArrowDownToLine,
	ChevronRight,
	Clock,
	Download,
	FileQuestion,
	FolderOpen,
	Link2,
	Lock,
	ShieldCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Brand } from "#/components/brand";
import { FileGlyph } from "#/components/file-icon";
import {
	Badge,
	Button,
	buttonClass,
	Card,
	EmptyState,
	Field,
	Input,
	Toaster,
} from "#/components/ui";
import { previewKindOf } from "#/lib/files";
import { formatBytes, formatDate } from "#/lib/format";
import type { PublicShareView } from "#/lib/types";
import { shareDownloadUrl } from "#/lib/urls";
import { useObjectUrl } from "#/lib/use-object-url";
import { getPublicShareFn } from "#/server/shares.functions";

export const Route = createFileRoute("/s/$token")({
	validateSearch: z.object({ path: z.string().max(2048).optional() }),
	loaderDeps: ({ search }) => ({ path: search.path ?? "" }),
	loader: async ({ params, deps }): Promise<PublicShareView> => {
		try {
			return await getPublicShareFn({
				data: { token: params.token, path: deps.path },
			});
		} catch {
			return {
				locked: false,
				error: "not_found",
				share: null,
				path: "",
				entries: [],
				breadcrumbs: [],
				retryAfterSeconds: 0,
			};
		}
	},
	head: () => ({ meta: [{ title: "Shared with you · smb2go" }] }),
	component: PublicSharePage,
});

const ERROR_COPY: Record<
	NonNullable<PublicShareView["error"]>,
	{ title: string; description: string }
> = {
	not_found: {
		title: "This link is not valid",
		description: "The link may be mistyped or the share may have been removed.",
	},
	expired: {
		title: "This link has expired",
		description: "Ask the person who shared it for a fresh link.",
	},
	revoked: {
		title: "This link has been revoked",
		description: "The owner turned off public access to this item.",
	},
	exhausted: {
		title: "This link reached its limit",
		description: "The download limit for this link has been used up.",
	},
	connection_offline: {
		title: "The storage is unavailable",
		description:
			"The gateway cannot reach the storage behind this link right now. Try again later.",
	},
};

function PublicSharePage() {
	const view = Route.useLoaderData();
	const { token } = Route.useParams();
	const search = Route.useSearch();
	const router = useRouter();
	const navigate = useNavigate({ from: "/s/$token" });

	const [password, setPassword] = useState("");
	const [passwordError, setPasswordError] = useState<string | null>(null);
	const [unlocking, setUnlocking] = useState(false);

	async function unlock(event: React.FormEvent) {
		event.preventDefault();
		setUnlocking(true);
		setPasswordError(null);
		try {
			const result = await getPublicShareFn({
				data: { token, path: search.path ?? "", password },
			});
			if (result.locked) {
				const minutes = Math.max(
					1,
					Math.ceil((result.retryAfterSeconds ?? 0) / 60),
				);
				setPasswordError(
					(result.retryAfterSeconds ?? 0) > 0
						? `Too many attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`
						: "That password is not correct.",
				);
				return;
			}
			setPassword("");
			await router.invalidate();
		} catch {
			setPasswordError("The link could not be opened. Try again.");
		} finally {
			setUnlocking(false);
		}
	}

	function goToPath(path: string) {
		navigate({ search: { path: path || undefined } });
	}

	const unlockThrottled = view.retryAfterSeconds > 0;
	const limitedLink = view.share?.maxDownloads != null;

	return (
		<div className="flex min-h-screen flex-col bg-canvas">
			<header className="border-b border-slate-200/70 bg-white/80 backdrop-blur">
				<div className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between px-4 sm:px-6">
					<Brand />
					<Badge tone="teal">
						<Link2 className="h-3 w-3" />
						Shared with you
					</Badge>
				</div>
			</header>

			<main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
				{view.locked ? (
					<Card className="mx-auto max-w-md p-6 sm:p-8">
						<div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-100">
							<Lock className="h-5 w-5" />
						</div>
						<h1 className="mt-5 text-xl font-semibold tracking-tight text-slate-900">
							This link is password protected
						</h1>
						<p className="mt-1.5 text-sm leading-relaxed text-slate-500">
							Enter the password provided by the person who shared “
							{view.share?.name ?? "this item"}”.
						</p>
						{unlockThrottled ? (
							<div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
								Too many attempts. Try again in{" "}
								{Math.max(1, Math.ceil(view.retryAfterSeconds / 60))} minutes.
							</div>
						) : null}
						<form onSubmit={unlock} className="mt-6 space-y-4">
							<Field
								label="Password"
								htmlFor="share-unlock"
								error={passwordError}
							>
								<Input
									id="share-unlock"
									type="password"
									autoFocus
									value={password}
									onChange={(event) => setPassword(event.target.value)}
									placeholder="Share password"
									autoComplete="off"
									required
								/>
							</Field>
							<Button
								type="submit"
								variant="primary"
								className="w-full"
								loading={unlocking}
								disabled={unlockThrottled}
							>
								Unlock link
							</Button>
						</form>
					</Card>
				) : view.error ? (
					<Card className="mx-auto max-w-md p-8 text-center">
						<div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-50 text-slate-400 ring-1 ring-slate-100">
							<AlertTriangle className="h-5 w-5" />
						</div>
						<h1 className="mt-4 text-lg font-semibold text-slate-900">
							{ERROR_COPY[view.error].title}
						</h1>
						<p className="mt-1.5 text-sm leading-relaxed text-slate-500">
							{ERROR_COPY[view.error].description}
						</p>
						<Link
							to="/"
							className={buttonClass({
								variant: "secondary",
								size: "sm",
								className: "mt-6",
							})}
						>
							Go to smb2go
						</Link>
					</Card>
				) : view.share ? (
					<div className="space-y-4">
						<Card className="overflow-hidden">
							<div className="flex flex-col gap-4 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
								<div className="flex min-w-0 items-start gap-3">
									<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-50 ring-1 ring-slate-100">
										<FileGlyph
											name={view.share.name}
											type={view.share.kind}
											className="h-5 w-5"
											folderClassName="text-teal-600"
										/>
									</div>
									<div className="min-w-0">
										<h1 className="truncate text-lg font-semibold tracking-tight text-slate-900">
											{view.share.name}
										</h1>
										<p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
											<span>
												{view.share.kind === "dir"
													? "Shared folder"
													: "Shared file"}
											</span>
											{view.share.size !== null ? (
												<span>· {formatBytes(view.share.size)}</span>
											) : null}
											{view.share.modifiedAt ? (
												<span>
													· modified {formatDate(view.share.modifiedAt)}
												</span>
											) : null}
										</p>
									</div>
								</div>
								{view.share.kind === "file" ? (
									<a
										href={shareDownloadUrl(token, "", { inline: false })}
										className={buttonClass({
											variant: "primary",
											className: "shrink-0",
										})}
										download
									>
										<Download className="h-4 w-4" />
										Download
									</a>
								) : null}
							</div>

							{view.share.kind === "file" ? (
								<FileShareBody view={view} token={token} />
							) : (
								<>
									{view.breadcrumbs.length > 1 ? (
										<div className="flex flex-wrap items-center gap-1 border-b border-slate-100 px-5 py-2.5 text-xs">
											{view.breadcrumbs.map((crumb, index) => (
												<span
													key={crumb.path || "share-root"}
													className="flex items-center gap-1"
												>
													{index > 0 ? (
														<ChevronRight className="h-3 w-3 text-slate-300" />
													) : null}
													<button
														type="button"
														onClick={() => goToPath(crumb.path)}
														className={`rounded px-1.5 py-0.5 font-medium transition-colors hover:bg-slate-100 ${
															index === view.breadcrumbs.length - 1
																? "text-slate-900"
																: "text-slate-500"
														}`}
													>
														{crumb.name}
													</button>
												</span>
											))}
										</div>
									) : null}

									{view.entries.length === 0 ? (
										<EmptyState
											icon={<FolderOpen className="h-5 w-5" />}
											title="This folder is empty"
											description="There are no files or subfolders to show here."
										/>
									) : (
										<div className="overflow-x-auto">
											<table className="w-full min-w-[520px] border-collapse text-left">
												<thead>
													<tr className="border-b border-slate-100">
														<th className="pb-2 pl-5 pt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
															Name
														</th>
														<th className="w-24 pb-2 pr-6 pt-3 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
															Size
														</th>
														<th className="w-32 pb-2 pr-3 pt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
															Modified
														</th>
														<th className="w-12 pb-2 pr-5 pt-3" />
													</tr>
												</thead>
												<tbody>
													{view.entries.map((entry) => {
														const relativePath = entry.path;
														return (
															<tr
																key={relativePath}
																className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70"
															>
																<td className="py-2 pl-5">
																	{entry.type === "dir" ? (
																		<button
																			type="button"
																			onClick={() => goToPath(relativePath)}
																			className="flex w-full items-center gap-2.5 text-left"
																		>
																			<FileGlyph
																				name={entry.name}
																				type={entry.type}
																			/>
																			<span className="truncate text-[13px] font-medium text-slate-800">
																				{entry.name}
																			</span>
																			<ChevronRight className="ml-auto h-4 w-4 text-slate-300" />
																		</button>
																	) : (
																		<a
																			href={shareDownloadUrl(
																				token,
																				relativePath,
																				{ inline: !limitedLink },
																			)}
																			target={
																				limitedLink ? undefined : "_blank"
																			}
																			rel={
																				limitedLink ? undefined : "noreferrer"
																			}
																			download={limitedLink ? true : undefined}
																			className="flex items-center gap-2.5"
																		>
																			<FileGlyph
																				name={entry.name}
																				type={entry.type}
																			/>
																			<span className="truncate text-[13px] font-medium text-slate-800">
																				{entry.name}
																			</span>
																		</a>
																	)}
																</td>
																<td className="py-2 text-right text-[12px] tabular-nums text-slate-500">
																	{entry.type === "dir"
																		? "—"
																		: formatBytes(entry.size)}
																</td>
																<td className="py-2 text-[12px] text-slate-500">
																	{formatDate(entry.modifiedAt)}
																</td>
																<td className="py-2 pr-5">
																	{entry.type === "file" ? (
																		<a
																			href={shareDownloadUrl(
																				token,
																				relativePath,
																				{ inline: false },
																			)}
																			download
																			className={buttonClass({
																				variant: "ghost",
																				size: "icon-xs",
																			})}
																			title={`Download ${entry.name}`}
																			aria-label={`Download ${entry.name}`}
																		>
																			<ArrowDownToLine className="h-3.5 w-3.5" />
																		</a>
																	) : (
																		<ChevronRight className="ml-auto h-4 w-4 text-slate-300" />
																	)}
																</td>
															</tr>
														);
													})}
												</tbody>
											</table>
										</div>
									)}
								</>
							)}
						</Card>

						<div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
							<span className="inline-flex items-center gap-1.5">
								<ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
								Shared securely through smb2go
							</span>
							<span className="inline-flex items-center gap-2">
								{view.share.expiresAt ? (
									<span className="inline-flex items-center gap-1">
										<Clock className="h-3 w-3" /> Expires{" "}
										{formatDate(view.share.expiresAt)}
									</span>
								) : null}
								<span>
									{view.share.downloadCount}{" "}
									{view.share.downloadCount === 1 ? "download" : "downloads"}
									{view.share.maxDownloads
										? ` of ${view.share.maxDownloads}`
										: ""}
								</span>
								{limitedLink ? (
									<span className="text-amber-700">
										Previews are disabled on limited links.
									</span>
								) : null}
							</span>
						</div>
					</div>
				) : null}
			</main>

			<footer className="border-t border-slate-200/70 py-4 text-center text-[11px] text-slate-400">
				Powered by{" "}
				<Link to="/" className="font-medium text-slate-500 hover:text-teal-700">
					smb2go
				</Link>
			</footer>
			<Toaster />
		</div>
	);
}

function FileShareBody({
	view,
	token,
}: {
	view: PublicShareView;
	token: string;
}) {
	const share = view.share;
	const limited = share?.maxDownloads != null;
	const kind = share ? previewKindOf(share.name) : "none";
	const url = shareDownloadUrl(token, "", { inline: true });
	const imageTooLarge =
		kind === "image" && (share?.size ?? 0) > 25 * 1024 * 1024;
	const image = useObjectUrl(
		url,
		kind === "image" && !imageTooLarge && !limited,
	);
	const media = useObjectUrl(
		url,
		import.meta.env.DEV && !limited && (kind === "audio" || kind === "video"),
	);
	const [text, setText] = useState<string | null>(null);
	const [textError, setTextError] = useState(false);
	const tooLarge =
		kind === "text" && share?.size !== null && (share?.size ?? 0) > 1_000_000;

	useEffect(() => {
		if (kind !== "text" || tooLarge || !share || limited) return;
		const controller = new AbortController();
		setText(null);
		setTextError(false);
		fetch(url, { signal: controller.signal })
			.then(async (response) => {
				if (!response.ok) throw new Error("Preview failed");
				return response.text();
			})
			.then((value) => setText(value))
			.catch((error: unknown) => {
				if (error instanceof DOMException && error.name === "AbortError")
					return;
				setTextError(true);
			});
		return () => controller.abort();
	}, [kind, tooLarge, share, url, limited]);

	if (!share) return null;

	if (limited) {
		return (
			<div className="flex flex-col items-center justify-center px-6 py-14 text-center">
				<div className="rounded-2xl bg-slate-50 p-4 text-slate-400 ring-1 ring-slate-100">
					<FileGlyph name={share.name} type="file" className="h-7 w-7" />
				</div>
				<p className="mt-3 text-sm font-medium text-slate-800">
					Previews are off for this link
				</p>
				<p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
					This link has a download limit. Download the file to view it — each
					download counts toward the limit.
				</p>
			</div>
		);
	}

	if (kind === "image") {
		if (imageTooLarge) {
			return (
				<div className="flex flex-col items-center justify-center px-6 py-14 text-center">
					<p className="text-sm font-medium text-slate-800">
						Image too large to preview
					</p>
					<p className="mt-1 max-w-sm text-xs text-slate-500">
						Image previews are limited to 25 MB. Download the file to view it.
					</p>
				</div>
			);
		}
		if (image.error) {
			return (
				<div className="flex h-40 flex-col items-center justify-center gap-2 bg-slate-50 text-center text-xs text-slate-500">
					<AlertTriangle className="h-4 w-4 text-slate-400" />
					The preview could not be loaded.
				</div>
			);
		}
		if (image.loading || !image.url) {
			return (
				<div className="flex h-64 items-center justify-center bg-slate-50">
					<span className="text-xs text-slate-400">Loading preview…</span>
				</div>
			);
		}
		return (
			<div className="flex max-h-[62vh] items-center justify-center overflow-hidden bg-slate-50 p-3">
				<img
					src={image.url}
					alt={share.name}
					className="max-h-[58vh] w-auto max-w-full rounded-lg object-contain"
				/>
			</div>
		);
	}

	if (kind === "pdf") {
		return (
			<iframe
				src={url}
				title={share.name}
				className="h-[62vh] w-full border-0 bg-slate-50"
			/>
		);
	}

	if (kind === "text") {
		if (tooLarge) {
			return (
				<div className="flex flex-col items-center justify-center px-6 py-14 text-center">
					<p className="text-sm font-medium text-slate-800">
						Too large to preview
					</p>
					<p className="mt-1 max-w-sm text-xs text-slate-500">
						Text previews are limited to 1 MB. Download the file to read it.
					</p>
				</div>
			);
		}
		if (textError) {
			return (
				<div className="flex items-start gap-2 bg-rose-50 px-5 py-4 text-xs text-rose-700">
					<AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
					The preview could not be loaded. Download the file instead.
				</div>
			);
		}
		if (text === null) {
			return (
				<div className="flex h-56 items-center justify-center bg-slate-50">
					<span className="text-xs text-slate-400">Loading preview…</span>
				</div>
			);
		}
		return (
			<pre className="max-h-[62vh] overflow-auto bg-slate-50 p-5 text-xs leading-relaxed text-slate-700 scrollbar-thin">
				{text}
			</pre>
		);
	}

	if (kind === "audio" || kind === "video") {
		const src = import.meta.env.DEV ? media.url : url;
		if (!src) {
			return (
				<div className="flex h-40 items-center justify-center bg-slate-50 text-xs text-slate-400">
					Loading preview…
				</div>
			);
		}
		return (
			<div className="bg-slate-50 p-4">
				{kind === "audio" ? (
					<>
						{/* biome-ignore lint/a11y/useMediaCaption: shared user media cannot ship caption tracks */}
						<audio controls src={src} className="w-full">
							Your browser cannot play this audio file.
						</audio>
					</>
				) : (
					<>
						{/* biome-ignore lint/a11y/useMediaCaption: shared user media cannot ship caption tracks */}
						<video
							controls
							src={src}
							className="mx-auto max-h-[58vh] w-full rounded-lg bg-slate-900"
						>
							Your browser cannot play this video file.
						</video>
					</>
				)}
			</div>
		);
	}

	return (
		<div className="flex flex-col items-center justify-center px-6 py-14 text-center">
			<div className="rounded-2xl bg-slate-50 p-4 text-slate-400 ring-1 ring-slate-100">
				<FileQuestion className="h-7 w-7" />
			</div>
			<p className="mt-3 text-sm font-medium text-slate-800">
				Download to open this file
			</p>
			<p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
				There is no safe browser preview for this file type. Use the download
				button above for a copy of the original.
			</p>
		</div>
	);
}
