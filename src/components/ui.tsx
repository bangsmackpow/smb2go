import { cva, type VariantProps } from "class-variance-authority";
import {
	AlertCircle,
	Check,
	ChevronDown,
	Info,
	Loader2,
	X,
} from "lucide-react";
import {
	type ButtonHTMLAttributes,
	type HTMLAttributes,
	type InputHTMLAttributes,
	type ReactNode,
	type SelectHTMLAttributes,
	useEffect,
	useRef,
	useState,
} from "react";
import { cn } from "#/lib/utils";

/* -------------------------------------------------------------------------- */
/* Buttons                                                                    */
/* -------------------------------------------------------------------------- */

const buttonVariants = cva(
	"inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600/30 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50",
	{
		variants: {
			variant: {
				primary: "bg-teal-700 text-white shadow-sm hover:bg-teal-800",
				secondary:
					"border border-slate-200 bg-white text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 hover:bg-slate-50",
				ghost: "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
				subtle: "bg-teal-50 text-teal-800 hover:bg-teal-100",
				danger: "bg-rose-600 text-white shadow-sm hover:bg-rose-700",
				"danger-ghost": "text-rose-600 hover:bg-rose-50",
				link: "h-auto rounded-none p-0 text-teal-700 hover:underline",
			},
			size: {
				sm: "h-8 px-3 text-xs",
				md: "h-10 px-4 text-sm",
				lg: "h-11 px-5 text-sm",
				icon: "h-9 w-9",
				"icon-sm": "h-8 w-8",
				"icon-xs": "h-7 w-7",
			},
		},
		defaultVariants: {
			variant: "secondary",
			size: "md",
		},
	},
);

export interface ButtonProps
	extends ButtonHTMLAttributes<HTMLButtonElement>,
		VariantProps<typeof buttonVariants> {
	loading?: boolean;
}

export function Button({
	className,
	variant,
	size,
	loading,
	disabled,
	children,
	...props
}: ButtonProps) {
	return (
		<button
			className={cn(buttonVariants({ variant, size }), className)}
			disabled={disabled || loading}
			{...props}
		>
			{loading ? (
				<Loader2 className="h-4 w-4 animate-spin" aria-hidden />
			) : null}
			{children}
		</button>
	);
}

export function buttonClass(
	options?: VariantProps<typeof buttonVariants> & { className?: string },
) {
	const { className, ...rest } = options ?? {};
	return cn(buttonVariants(rest), className);
}

/* -------------------------------------------------------------------------- */
/* Form controls                                                              */
/* -------------------------------------------------------------------------- */

export const inputClass =
	"h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-[0_1px_1px_rgba(15,23,42,0.02)] outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 disabled:bg-slate-50 disabled:text-slate-500";

export function Input({
	className,
	...props
}: InputHTMLAttributes<HTMLInputElement>) {
	return <input className={cn(inputClass, className)} {...props} />;
}

export function Select({
	className,
	children,
	...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
	return (
		<div className="relative">
			<select
				className={cn(inputClass, "appearance-none pr-9", className)}
				{...props}
			>
				{children}
			</select>
			<ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
		</div>
	);
}

export function Field({
	label,
	hint,
	error,
	htmlFor,
	children,
	className,
	optional,
}: {
	label: string;
	hint?: string;
	error?: string | null;
	htmlFor?: string;
	children: ReactNode;
	className?: string;
	optional?: boolean;
}) {
	return (
		<div className={cn("space-y-1.5", className)}>
			<label
				htmlFor={htmlFor}
				className="flex items-center justify-between text-[13px] font-medium text-slate-700"
			>
				<span>{label}</span>
				{optional ? (
					<span className="text-[11px] font-normal text-slate-400">
						Optional
					</span>
				) : null}
			</label>
			{children}
			{error ? (
				<p className="text-xs text-rose-600">{error}</p>
			) : hint ? (
				<p className="text-xs text-slate-500">{hint}</p>
			) : null}
		</div>
	);
}

export function Checkbox({
	className,
	...props
}: InputHTMLAttributes<HTMLInputElement>) {
	return (
		<input
			type="checkbox"
			className={cn(
				"h-4 w-4 rounded border-slate-300 text-teal-700 accent-teal-700 focus:ring-teal-600/30",
				className,
			)}
			{...props}
		/>
	);
}

/* -------------------------------------------------------------------------- */
/* Surfaces                                                                   */
/* -------------------------------------------------------------------------- */

export function Card({
	className,
	children,
	...props
}: HTMLAttributes<HTMLDivElement>) {
	return (
		<div
			className={cn(
				"rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]",
				className,
			)}
			{...props}
		>
			{children}
		</div>
	);
}

const badgeVariants = cva(
	"inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
	{
		variants: {
			tone: {
				neutral: "bg-slate-50 text-slate-600 ring-slate-200",
				success: "bg-emerald-50 text-emerald-700 ring-emerald-200",
				warning: "bg-amber-50 text-amber-800 ring-amber-200",
				danger: "bg-rose-50 text-rose-700 ring-rose-200",
				info: "bg-sky-50 text-sky-700 ring-sky-200",
				teal: "bg-teal-50 text-teal-800 ring-teal-200",
				outline: "bg-white text-slate-600 ring-slate-200",
			},
		},
		defaultVariants: { tone: "neutral" },
	},
);

export function Badge({
	tone,
	className,
	children,
}: VariantProps<typeof badgeVariants> & {
	className?: string;
	children: ReactNode;
}) {
	return (
		<span className={cn(badgeVariants({ tone }), className)}>{children}</span>
	);
}

export function PageHeader({
	eyebrow,
	title,
	description,
	actions,
	className,
}: {
	eyebrow?: string;
	title: ReactNode;
	description?: ReactNode;
	actions?: ReactNode;
	className?: string;
}) {
	return (
		<div
			className={cn(
				"flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between",
				className,
			)}
		>
			<div className="min-w-0">
				{eyebrow ? (
					<p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-700">
						{eyebrow}
					</p>
				) : null}
				<h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-[-0.02em] text-slate-900">
					{title}
				</h1>
				{description ? (
					<p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-500">
						{description}
					</p>
				) : null}
			</div>
			{actions ? (
				<div className="flex shrink-0 flex-wrap items-center gap-2">
					{actions}
				</div>
			) : null}
		</div>
	);
}

export function StatCard({
	label,
	value,
	hint,
	icon,
}: {
	label: string;
	value: ReactNode;
	hint?: ReactNode;
	icon?: ReactNode;
}) {
	return (
		<Card className="p-4 sm:p-5">
			<div className="flex items-start justify-between gap-3">
				<div>
					<p className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400">
						{label}
					</p>
					<p className="mt-2 text-xl font-semibold tabular-nums tracking-tight text-slate-900 sm:text-2xl">
						{value}
					</p>
					{hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
				</div>
				{icon ? (
					<div className="hidden rounded-lg bg-slate-50 p-2 text-slate-400 ring-1 ring-slate-100 sm:block">
						{icon}
					</div>
				) : null}
			</div>
		</Card>
	);
}

export function EmptyState({
	icon,
	title,
	description,
	action,
	className,
}: {
	icon: ReactNode;
	title: string;
	description: string;
	action?: ReactNode;
	className?: string;
}) {
	return (
		<div
			className={cn(
				"flex flex-col items-center justify-center px-6 py-16 text-center",
				className,
			)}
		>
			<div className="rounded-xl bg-slate-50 p-3 text-slate-400 ring-1 ring-slate-100">
				{icon}
			</div>
			<h3 className="mt-4 text-sm font-semibold text-slate-900">{title}</h3>
			<p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>
			{action ? <div className="mt-5">{action}</div> : null}
		</div>
	);
}

export function Spinner({ className }: { className?: string }) {
	return (
		<Loader2
			className={cn("h-4 w-4 animate-spin text-slate-400", className)}
			aria-hidden
		/>
	);
}

/* -------------------------------------------------------------------------- */
/* Modal                                                                      */
/* -------------------------------------------------------------------------- */

export function Modal({
	open,
	onClose,
	title,
	description,
	children,
	footer,
	size = "md",
}: {
	open: boolean;
	onClose: () => void;
	title: ReactNode;
	description?: ReactNode;
	children: ReactNode;
	footer?: ReactNode;
	size?: "sm" | "md" | "lg";
}) {
	const panelRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!open) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		document.addEventListener("keydown", onKeyDown);
		const previous = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		const timer = window.setTimeout(() => panelRef.current?.focus(), 20);
		return () => {
			document.removeEventListener("keydown", onKeyDown);
			document.body.style.overflow = previous;
			window.clearTimeout(timer);
		};
	}, [open, onClose]);

	if (!open) return null;

	const width =
		size === "sm" ? "max-w-sm" : size === "lg" ? "max-w-2xl" : "max-w-lg";

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center p-4">
			<button
				type="button"
				aria-label="Close dialog"
				className="absolute inset-0 cursor-default bg-slate-900/25 backdrop-blur-[2px] fade-in"
				onClick={onClose}
			/>
			<div
				ref={panelRef}
				role="dialog"
				aria-modal="true"
				tabIndex={-1}
				className={cn(
					"relative z-10 w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_24px_64px_-24px_rgba(15,23,42,0.35)] outline-none pop-in",
					width,
				)}
			>
				<div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
					<div>
						<h2 className="text-[15px] font-semibold text-slate-900">
							{title}
						</h2>
						{description ? (
							<p className="mt-0.5 text-xs leading-relaxed text-slate-500">
								{description}
							</p>
						) : null}
					</div>
					<Button
						variant="ghost"
						size="icon-xs"
						onClick={onClose}
						aria-label="Close"
					>
						<X className="h-4 w-4" />
					</Button>
				</div>
				<div className="max-h-[70vh] overflow-y-auto px-5 py-4 scrollbar-thin">
					{children}
				</div>
				{footer ? (
					<div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5">
						{footer}
					</div>
				) : null}
			</div>
		</div>
	);
}

/* -------------------------------------------------------------------------- */
/* Toasts                                                                     */
/* -------------------------------------------------------------------------- */

export type ToastTone = "success" | "error" | "info";

interface ToastItem {
	id: number;
	title: string;
	description?: string;
	tone: ToastTone;
}

let toasts: ToastItem[] = [];
let listeners: ((items: ToastItem[]) => void)[] = [];
let toastId = 0;

function emit() {
	for (const listener of listeners) listener(toasts);
}

function pushToast(title: string, tone: ToastTone, description?: string) {
	const id = ++toastId;
	toasts = [...toasts, { id, title, tone, description }];
	emit();
	window.setTimeout(() => {
		toasts = toasts.filter((item) => item.id !== id);
		emit();
	}, 4500);
}

export const toast = {
	success: (title: string, description?: string) =>
		pushToast(title, "success", description),
	error: (title: string, description?: string) =>
		pushToast(title, "error", description),
	info: (title: string, description?: string) =>
		pushToast(title, "info", description),
};

const toneStyles: Record<ToastTone, { ring: string; icon: ReactNode }> = {
	success: {
		ring: "ring-emerald-200",
		icon: <Check className="h-4 w-4 text-emerald-600" />,
	},
	error: {
		ring: "ring-rose-200",
		icon: <AlertCircle className="h-4 w-4 text-rose-600" />,
	},
	info: {
		ring: "ring-sky-200",
		icon: <Info className="h-4 w-4 text-sky-600" />,
	},
};

export function Toaster() {
	const [items, setItems] = useState<ToastItem[]>(toasts);
	useEffect(() => {
		const listener = (next: ToastItem[]) => setItems(next);
		listeners.push(listener);
		listener(toasts);
		return () => {
			listeners = listeners.filter((entry) => entry !== listener);
		};
	}, []);

	return (
		<div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex w-[min(360px,calc(100vw-2.5rem))] flex-col gap-2">
			{items.map((item) => (
				<div
					key={item.id}
					className={cn(
						"pointer-events-auto flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.22)] slide-in ring-1 ring-inset",
						toneStyles[item.tone].ring,
					)}
				>
					<span className="mt-0.5">{toneStyles[item.tone].icon}</span>
					<div className="min-w-0">
						<p className="text-sm font-medium text-slate-900">{item.title}</p>
						{item.description ? (
							<p className="mt-0.5 text-xs leading-relaxed text-slate-500">
								{item.description}
							</p>
						) : null}
					</div>
					<button
						type="button"
						className="ml-auto text-slate-400 transition hover:text-slate-600"
						onClick={() => {
							toasts = toasts.filter((entry) => entry.id !== item.id);
							emit();
						}}
						aria-label="Dismiss"
					>
						<X className="h-3.5 w-3.5" />
					</button>
				</div>
			))}
		</div>
	);
}
