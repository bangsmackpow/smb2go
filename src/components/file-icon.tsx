import {
	File,
	FileArchive,
	FileCode2,
	FileSpreadsheet,
	FileText,
	Folder,
	Image as ImageIcon,
	Music,
	Presentation,
	Video,
} from "lucide-react";
import { categoryOf } from "#/lib/files";
import { cn } from "#/lib/utils";

export function FileGlyph({
	name,
	type,
	className,
	folderClassName,
}: {
	name: string;
	type: "file" | "dir";
	className?: string;
	folderClassName?: string;
}) {
	if (type === "dir") {
		return (
			<Folder
				className={cn(
					"h-[18px] w-[18px] text-teal-600",
					folderClassName,
					className,
				)}
				strokeWidth={1.8}
			/>
		);
	}

	const category = categoryOf(name);
	const Icon =
		category === "image"
			? ImageIcon
			: category === "pdf" || category === "text" || category === "document"
				? FileText
				: category === "spreadsheet"
					? FileSpreadsheet
					: category === "code"
						? FileCode2
						: category === "archive"
							? FileArchive
							: category === "audio"
								? Music
								: category === "video"
									? Video
									: name.toLowerCase().endsWith(".pptx") ||
											name.toLowerCase().endsWith(".ppt")
										? Presentation
										: File;

	return (
		<Icon
			className={cn("h-[18px] w-[18px] text-slate-400", className)}
			strokeWidth={1.7}
		/>
	);
}
