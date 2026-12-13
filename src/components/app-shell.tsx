import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import {
	Activity,
	FolderOpen,
	LayoutDashboard,
	Link2,
	LogOut,
	Menu,
	Server,
	Settings,
	X,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { initials } from "#/lib/format";
import type { CurrentUser } from "#/lib/types";
import { cn } from "#/lib/utils";
import { logoutFn } from "#/server/auth.functions";
import { Brand } from "./brand";
import { Button, Toaster, toast } from "./ui";

const NAV_GROUPS = [
	{
		label: "Workspace",
		items: [
			{ to: "/", label: "Overview", icon: LayoutDashboard, exact: true },
			{ to: "/files", label: "Files", icon: FolderOpen },
			{ to: "/shares", label: "Shared links", icon: Link2 },
			{ to: "/activity", label: "Activity", icon: Activity },
		],
	},
	{
		label: "Setup",
		items: [{ to: "/connections", label: "Connections", icon: Server }],
	},
	{
		label: "Admin",
		items: [{ to: "/settings", label: "Settings", icon: Settings }],
	},
];

function NavItem({
	to,
	label,
	icon: Icon,
	exact,
	onNavigate,
}: {
	to: string;
	label: string;
	icon: typeof LayoutDashboard;
	exact?: boolean;
	onNavigate: () => void;
}) {
	const pathname = useRouterState({
		select: (state) => state.location.pathname,
	});
	const active = exact
		? pathname === to
		: pathname === to || pathname.startsWith(`${to}/`);

	return (
		<Link
			to={to}
			onClick={onNavigate}
			className={cn(
				"group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
				active
					? "bg-slate-100 text-slate-900"
					: "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
			)}
		>
			<Icon
				className={cn(
					"h-4 w-4 transition-colors",
					active
						? "text-teal-700"
						: "text-slate-400 group-hover:text-slate-500",
				)}
				strokeWidth={1.9}
			/>
			{label}
			{active ? (
				<span className="ml-auto h-1.5 w-1.5 rounded-full bg-teal-600" />
			) : null}
		</Link>
	);
}

function SidebarContent({
	user,
	onNavigate,
}: {
	user: CurrentUser;
	onNavigate: () => void;
}) {
	const router = useRouter();
	const [signingOut, setSigningOut] = useState(false);

	async function handleSignOut() {
		setSigningOut(true);
		try {
			await logoutFn();
			await router.invalidate();
			router.navigate({ to: "/login" });
		} catch {
			toast.error("Could not sign out", "Refresh the page and try again.");
			setSigningOut(false);
		}
	}

	return (
		<div className="flex h-full flex-col">
			<div className="px-3 pb-5 pt-1">
				<Brand />
			</div>

			<nav className="flex-1 space-y-6 overflow-y-auto px-2 scrollbar-thin">
				{NAV_GROUPS.map((group) => (
					<div key={group.label}>
						<p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
							{group.label}
						</p>
						<div className="space-y-0.5">
							{group.items.map((item) => (
								<NavItem key={item.to} {...item} onNavigate={onNavigate} />
							))}
						</div>
					</div>
				))}
			</nav>

			<div className="mt-4 border-t border-slate-100 px-3 pt-3">
				<div className="flex items-center gap-2.5 rounded-xl px-1.5 py-2">
					<div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200/70">
						{initials(user.name, user.email)}
					</div>
					<div className="min-w-0 flex-1">
						<p className="truncate text-[12px] font-medium leading-tight text-slate-800">
							{user.name || user.email.split("@")[0]}
						</p>
						<p className="truncate text-[11px] leading-tight text-slate-400">
							{user.email}
						</p>
					</div>
					<Button
						variant="ghost"
						size="icon-xs"
						onClick={handleSignOut}
						loading={signingOut}
						aria-label="Sign out"
						title="Sign out"
					>
						{signingOut ? null : <LogOut className="h-3.5 w-3.5" />}
					</Button>
				</div>
			</div>
		</div>
	);
}

export function AppShell({
	user,
	children,
}: {
	user: CurrentUser;
	children: ReactNode;
}) {
	const [drawerOpen, setDrawerOpen] = useState(false);

	return (
		<div className="min-h-screen bg-canvas">
			<aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200/80 bg-white lg:block">
				<SidebarContent user={user} onNavigate={() => undefined} />
			</aside>

			<div className="lg:pl-64">
				<header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur lg:hidden">
					<Brand />
					<Button
						variant="ghost"
						size="icon"
						onClick={() => setDrawerOpen(true)}
						aria-label="Open navigation"
					>
						<Menu className="h-5 w-5" />
					</Button>
				</header>

				<main className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-7 lg:px-10 lg:py-9">
					{children}
				</main>
			</div>

			{drawerOpen ? (
				<div className="fixed inset-0 z-40 lg:hidden">
					<button
						type="button"
						aria-label="Close navigation"
						className="absolute inset-0 bg-slate-900/25 backdrop-blur-[2px] fade-in"
						onClick={() => setDrawerOpen(false)}
					/>
					<div className="absolute inset-y-0 left-0 w-[280px] border-r border-slate-200 bg-white p-3 shadow-xl slide-in">
						<div className="mb-2 flex justify-end">
							<Button
								variant="ghost"
								size="icon-sm"
								onClick={() => setDrawerOpen(false)}
								aria-label="Close navigation"
							>
								<X className="h-4 w-4" />
							</Button>
						</div>
						<SidebarContent
							user={user}
							onNavigate={() => setDrawerOpen(false)}
						/>
					</div>
				</div>
			) : null}

			<Toaster />
		</div>
	);
}

export function usePageTitle(title: string) {
	useEffect(() => {
		document.title = `${title} · better owncloud`;
	}, [title]);
}
