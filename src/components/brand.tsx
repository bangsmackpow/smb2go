import {
	ArrowRight,
	CloudOff,
	HardDrive,
	LockKeyhole,
	MonitorSmartphone,
	ShieldCheck,
	Waypoints,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "#/lib/utils";

export function BrandMark({ className }: { className?: string }) {
	return (
		<svg
			viewBox="0 0 32 32"
			className={cn("h-8 w-8", className)}
			role="img"
			aria-label="better owncloud"
		>
			<title>better owncloud</title>
			<rect width="32" height="32" rx="9" fill="#0f766e" />
			<path
				d="M10.2 20.1h11.4a3.8 3.8 0 0 0 .5-7.6 6.2 6.2 0 0 0-11.7-1.3 3.9 3.9 0 0 0-.2 8.9Z"
				fill="#f0fdfa"
			/>
			<rect x="9.5" y="22.4" width="13" height="2.6" rx="1.3" fill="#99f6e4" />
			<circle cx="21" cy="23.7" r="1" fill="#0f766e" />
		</svg>
	);
}

export function Brand({
	compact = false,
	light = false,
}: {
	compact?: boolean;
	light?: boolean;
}) {
	return (
		<div className="flex items-center gap-2.5">
			<BrandMark />
			{compact ? null : (
				<div className="leading-none">
					<div className="flex items-baseline gap-1 text-[15px] font-semibold tracking-[-0.02em]">
						<span className={light ? "text-teal-200/80" : "text-slate-400"}>
							better
						</span>
						<span className={light ? "text-white" : "text-slate-900"}>
							owncloud
						</span>
					</div>
					<div
						className={cn(
							"mt-1 text-[9px] font-semibold uppercase tracking-[0.16em]",
							light ? "text-teal-200/70" : "text-slate-400",
						)}
					>
						SMB gateway
					</div>
				</div>
			)}
		</div>
	);
}

const steps = [
	{
		icon: MonitorSmartphone,
		title: "Any browser",
		detail: "No client to install",
	},
	{
		icon: LockKeyhole,
		title: "TLS · QUIC-ready",
		detail: "Encrypted in transit",
	},
	{
		icon: Waypoints,
		title: "Docker gateway",
		detail: "Inside your network",
	},
	{
		icon: HardDrive,
		title: "Existing SMB share",
		detail: "No data migration",
	},
];

export function AuthLayout({
	children,
	footer,
}: {
	children: ReactNode;
	footer?: ReactNode;
}) {
	return (
		<div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(480px,0.92fr)]">
			<div className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:min-h-0 lg:px-14 lg:py-10">
				<div className="flex items-center justify-between">
					<Brand />
					<span className="hidden text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400 sm:block">
						Self-hosted
					</span>
				</div>
				<div className="flex flex-1 items-center justify-center py-10">
					<div className="w-full max-w-[400px]">{children}</div>
				</div>
				<div className="text-xs text-slate-400">
					{footer ?? "Your storage stays on your network."}
				</div>
			</div>

			<aside className="relative hidden overflow-hidden border-l border-slate-200/70 bg-teal-50/50 lg:flex lg:flex-col lg:justify-center lg:px-14 lg:py-12">
				<div
					className="pointer-events-none absolute inset-0 opacity-[0.04]"
					style={{
						backgroundImage:
							"linear-gradient(#0f766e 1px, transparent 1px), linear-gradient(90deg, #0f766e 1px, transparent 1px)",
						backgroundSize: "28px 28px",
					}}
				/>
				<div className="relative max-w-md">
					<p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-700">
						SMB storage, anywhere
					</p>
					<h2 className="mt-3 text-[32px] font-semibold leading-[1.1] tracking-[-0.03em] text-slate-900">
						Your file server, without the VPN.
					</h2>
					<p className="mt-4 text-sm leading-relaxed text-slate-600">
						Point better owncloud at the shares you already have. Your team gets
						a calm, audited way in from anywhere — and nobody has to migrate a
						single byte.
					</p>

					<div className="mt-8 rounded-2xl border border-teal-100 bg-white/80 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-sm">
						<div className="space-y-2.5">
							{steps.map((step, index) => (
								<div key={step.title} className="flex items-center gap-3">
									<div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-teal-700 ring-1 ring-slate-100">
										<step.icon className="h-4 w-4" />
									</div>
									<div className="min-w-0 flex-1">
										<p className="text-[13px] font-medium text-slate-900">
											{step.title}
										</p>
										<p className="text-[11px] text-slate-500">{step.detail}</p>
									</div>
									{index < steps.length - 1 ? (
										<ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
									) : (
										<span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
									)}
								</div>
							))}
						</div>
						<div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
							<ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
							SMB credentials encrypted at rest with AES-256-GCM
						</div>
					</div>

					<div className="mt-6 flex items-center gap-4 text-[11px] text-slate-500">
						<span className="inline-flex items-center gap-1.5">
							<CloudOff className="h-3.5 w-3.5" /> No third-party storage
						</span>
						<span className="inline-flex items-center gap-1.5">
							<LockKeyhole className="h-3.5 w-3.5" /> TLS today, HTTP/3 ready
						</span>
					</div>
				</div>
			</aside>
		</div>
	);
}
