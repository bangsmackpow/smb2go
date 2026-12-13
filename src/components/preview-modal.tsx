import { AlertCircle, Download, FileQuestion, Link2 } from "lucide-react";
import { useEffect, useState } from "react";
import { previewKindOf } from "#/lib/files";
import { formatBytes, formatDateTime } from "#/lib/format";
import type { FileEntry } from "#/lib/types";
import { fileRawUrl } from "#/lib/urls";
import { useObjectUrl } from "#/lib/use-object-url";
import { FileGlyph } from "./file-icon";
import { Button, buttonClass, Modal, Spinner } from "./ui";

export function PreviewModal({
	open,
	onClose,
	connectionId,
	entry,
	onShare,
}: {
	open: boolean;
	onClose: () => void;
	connectionId: string;
	entry: FileEntry | null;
	onShare: () => void;
}) {
	const [text, setText] = useState<string | null>(null);
	const [loadingText, setLoadingText] = useState(false);
	const [textError, setTextError] = useState(false);

	const kind =
		entry && entry.type === "file" ? previewKindOf(entry.name) : "none";
	const url = entry ? fileRawUrl(connectionId, entry.path) : "";
	const tooLargeForImage =
		kind === "image" && (entry?.size ?? 0) > 25 * 1024 * 1024;
	const image = useObjectUrl(
		url,
		open && kind === "image" && !tooLargeForImage,
	);
	const blobMedia = import.meta.env.DEV;
	const media = useObjectUrl(
		url,
		open && blobMedia && (kind === "audio" || kind === "video"),
	);
	const mediaSrc = blobMedia ? media.url : url;

	useEffect(() => {
		if (!open || !entry || kind !== "text") {
			setText(null);
			setTextError(false);
			return;
		}
		if (entry.size !== null && entry.size > 1_000_000) {
			setText(null);
			return;
		}
		const controller = new AbortController();
		setLoadingText(true);
		setTextError(false);
		fetch(url, { signal: controller.signal })
			.then(async (response) => {
				if (!response.ok) throw new Error("Failed");
				return response.text();
			})
			.then((value) => setText(value))
			.catch((error) => {
				if (error instanceof DOMException && error.name === "AbortError")
					return;
				setTextError(true);
			})
			.finally(() => setLoadingText(false));
		return () => controller.abort();
	}, [open, entry, kind, url]);

	if (!entry) return null;

	const tooLargeForText =
		kind === "text" && entry.size !== null && entry.size > 1_000_000;

	return (
		<Modal
			open={open}
			onClose={onClose}
			title={<span className="break-all">{entry.name}</span>}
			description={`${formatBytes(entry.size)} · ${formatDateTime(entry.modifiedAt)}`}
			size="lg"
			footer={
				<>
					<Button variant="ghost" onClick={onClose}>
						Close
					</Button>
					<Button variant="secondary" onClick={onShare}>
						<Link2 className="h-4 w-4" />
						Share
					</Button>
					<a
						href={fileRawUrl(connectionId, entry.path, { download: true })}
						className={buttonClass({ variant: "primary" })}
						download
					>
						<Download className="h-4 w-4" />
						Download
					</a>
				</>
			}
		>
			<div className="space-y-3">
				<div className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
					<FileGlyph name={entry.name} type={entry.type} />
					<p className="truncate text-[11px] text-slate-500">/{entry.path}</p>
				</div>

				{kind === "image" ? (
					tooLargeForImage ? (
						<div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-8 text-center">
							<p className="text-sm font-medium text-slate-700">
								Image too large to preview
							</p>
							<p className="mt-1 text-xs text-slate-500">
								Image previews are limited to 25 MB. Download the file to view
								it.
							</p>
						</div>
					) : image.error ? (
						<div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
							<AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
							The image preview could not be loaded. Download the file instead.
						</div>
					) : image.loading || !image.url ? (
						<div className="flex h-56 items-center justify-center rounded-xl border border-slate-200 bg-slate-50">
							<Spinner className="h-5 w-5" />
						</div>
					) : (
						<div className="flex max-h-[58vh] items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
							<img
								src={image.url}
								alt={entry.name}
								className="max-h-[56vh] w-auto max-w-full rounded-lg object-contain"
							/>
						</div>
					)
				) : kind === "pdf" ? (
					<iframe
						src={url}
						title={entry.name}
						className="h-[58vh] w-full rounded-xl border border-slate-200 bg-slate-50"
					/>
				) : kind === "audio" ? (
					mediaSrc ? (
						<div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
							{/* biome-ignore lint/a11y/useMediaCaption: user-supplied media cannot ship caption tracks */}
							<audio controls src={mediaSrc} className="w-full">
								Your browser cannot play this audio file.
							</audio>
						</div>
					) : (
						<div className="flex h-32 items-center justify-center rounded-xl border border-slate-200 bg-slate-50">
							<Spinner className="h-5 w-5" />
						</div>
					)
				) : kind === "video" ? (
					mediaSrc ? (
						<div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
							{/* biome-ignore lint/a11y/useMediaCaption: user-supplied media cannot ship caption tracks */}
							<video controls src={mediaSrc} className="max-h-[58vh] w-full">
								Your browser cannot play this video file.
							</video>
						</div>
					) : (
						<div className="flex h-52 items-center justify-center rounded-xl border border-slate-200 bg-slate-50">
							<Spinner className="h-5 w-5" />
						</div>
					)
				) : kind === "text" ? (
					tooLargeForText ? (
						<div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-8 text-center">
							<p className="text-sm font-medium text-slate-700">
								Too large to preview
							</p>
							<p className="mt-1 text-xs text-slate-500">
								Text previews are limited to 1 MB. Download the file to read it.
							</p>
						</div>
					) : loadingText ? (
						<div className="flex h-44 items-center justify-center rounded-xl border border-slate-200 bg-slate-50">
							<Spinner className="h-5 w-5" />
						</div>
					) : textError ? (
						<div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
							<AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
							The preview could not be loaded. Download the file instead.
						</div>
					) : (
						<pre className="max-h-[56vh] overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700 scrollbar-thin">
							{text}
						</pre>
					)
				) : (
					<div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-6 py-14 text-center">
						<div className="rounded-xl bg-white p-3 text-slate-400 ring-1 ring-slate-200">
							<FileQuestion className="h-6 w-6" />
						</div>
						<p className="mt-3 text-sm font-medium text-slate-800">
							No preview for this file type
						</p>
						<p className="mt-1 text-xs text-slate-500">
							Download the file to open it locally.
						</p>
					</div>
				)}
			</div>
		</Modal>
	);
}
