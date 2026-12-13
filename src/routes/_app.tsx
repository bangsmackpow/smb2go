import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "#/components/app-shell";
import { getAuthStateFn } from "#/server/auth.functions";

export const Route = createFileRoute("/_app")({
	beforeLoad: async ({ location }) => {
		const state = await getAuthStateFn();
		if (state.needsSetup) throw redirect({ to: "/setup" });
		if (!state.user) {
			throw redirect({ to: "/login", search: { redirect: location.href } });
		}
		return {
			user: state.user,
			transport: state.transport,
			demoEnabled: state.demoEnabled,
			version: state.version,
		};
	},
	component: AppLayout,
});

function AppLayout() {
	const { user } = Route.useRouteContext();
	return (
		<AppShell user={user}>
			<Outlet />
		</AppShell>
	);
}
