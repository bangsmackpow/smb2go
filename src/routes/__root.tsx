import type { ErrorComponentProps } from "@tanstack/react-router";
import {
	createRootRoute,
	HeadContent,
	Link,
	Scripts,
} from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";
import { buttonClass } from "#/components/ui";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ name: "theme-color", content: "#f6f7f9" },
			{ title: "better owncloud — SMB storage, anywhere" },
			{
				name: "description",
				content:
					"A self-hosted Docker gateway that gives your team an encrypted, browser-based front door to existing SMB shares.",
			},
		],
		links: [
			{ rel: "stylesheet", href: appCss },
			{ rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
		],
	}),
	shellComponent: RootDocument,
	notFoundComponent: NotFound,
	errorComponent: RootError,
});

function RootDocument({ children }: { children: ReactNode }) {
	return (
		<html lang="en">
			<head>
				<HeadContent />
			</head>
			<body className="min-h-screen bg-canvas text-slate-900 antialiased">
				{children}
				<Scripts />
			</body>
		</html>
	);
}

function NotFound() {
	return (
		<div className="flex min-h-screen items-center justify-center px-6">
			<div className="max-w-sm text-center">
				<p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-700">
					404
				</p>
				<h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
					Page not found
				</h1>
				<p className="mt-2 text-sm text-slate-500">
					The page you were looking for does not exist, or the link has changed.
				</p>
				<Link
					to="/"
					className={buttonClass({ variant: "primary", className: "mt-6" })}
				>
					Back to overview
				</Link>
			</div>
		</div>
	);
}

function RootError({ error }: ErrorComponentProps) {
	const message =
		error instanceof Error
			? error.message
			: String(error ?? "The request could not be completed.");
	return (
		<div className="flex min-h-screen items-center justify-center px-6">
			<div className="max-w-md text-center">
				<div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
					<AlertTriangle className="h-5 w-5" />
				</div>
				<h1 className="mt-4 text-xl font-semibold tracking-tight text-slate-900">
					Something went wrong
				</h1>
				<p className="mt-2 text-sm leading-relaxed text-slate-500">{message}</p>
				<div className="mt-6 flex items-center justify-center gap-2">
					<button
						type="button"
						className={buttonClass({ variant: "secondary" })}
						onClick={() => window.location.reload()}
					>
						Reload
					</button>
					<Link to="/" className={buttonClass({ variant: "primary" })}>
						Back to overview
					</Link>
				</div>
			</div>
		</div>
	);
}
