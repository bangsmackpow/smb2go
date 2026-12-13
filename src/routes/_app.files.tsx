import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus, Server } from "lucide-react";
import { z } from "zod";
import { FileBrowser } from "#/components/file-browser";
import { buttonClass, Card, EmptyState, PageHeader } from "#/components/ui";
import type { ConnectionSummary, FileListing } from "#/lib/types";
import { listConnectionsFn } from "#/server/connections.functions";
import { listFilesFn } from "#/server/files.functions";

export const Route = createFileRoute("/_app/files")({
	validateSearch: z.object({
		connection: z.string().max(100).optional(),
		path: z.string().max(2048).optional(),
	}),
	loaderDeps: ({ search }) => ({
		connection: search.connection,
		path: search.path,
	}),
	loader: async ({ deps }) => {
		const connections = await listConnectionsFn();
		if (connections.length === 0) {
			return {
				connections,
				listing: null as FileListing | null,
				error: null as string | null,
				connectionId: "",
				path: "",
			};
		}
		const connectionId =
			deps.connection &&
			connections.some((connection) => connection.id === deps.connection)
				? deps.connection
				: connections[0].id;
		const path = deps.path ?? "";
		try {
			const listing = await listFilesFn({ data: { connectionId, path } });
			return {
				connections,
				listing,
				error: null as string | null,
				connectionId,
				path: listing.path,
			};
		} catch (error) {
			return {
				connections,
				listing: null as FileListing | null,
				error:
					error instanceof Error
						? error.message
						: "The folder could not be loaded. Check the connection and try again.",
				connectionId,
				path,
			};
		}
	},
	head: () => ({ meta: [{ title: "Files · better owncloud" }] }),
	component: FilesPage,
});

function FilesPage() {
	const data = Route.useLoaderData();
	const connections: ConnectionSummary[] = data.connections;

	return (
		<div className="space-y-5">
			<PageHeader
				eyebrow="Workspace"
				title="Files"
				description="Browse the connected shares, upload new files, and create links to anything you want to share."
				actions={
					<Link
						to="/connections"
						className={buttonClass({ variant: "secondary", size: "sm" })}
					>
						<Server className="h-3.5 w-3.5" />
						Manage connections
					</Link>
				}
			/>

			{connections.length === 0 ? (
				<Card>
					<EmptyState
						icon={<Server className="h-5 w-5" />}
						title="No storage connected"
						description="Add an SMB share or a local folder before browsing files."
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
				</Card>
			) : (
				<FileBrowser
					connections={connections}
					listing={data.listing}
					connectionId={data.connectionId}
					path={data.path}
					error={data.error}
				/>
			)}
		</div>
	);
}
