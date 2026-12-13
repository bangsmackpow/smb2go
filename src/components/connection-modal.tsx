import { AlertCircle, Check, HardDrive, Server, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { ConnectionSummary, ConnectionTestResult } from "#/lib/types";
import { cn } from "#/lib/utils";
import {
	saveConnectionFn,
	testDraftConnectionFn,
} from "#/server/connections.functions";
import { Button, Field, Input, Modal, toast } from "./ui";

interface FormState {
	name: string;
	driver: "smb" | "local";
	host: string;
	port: string;
	share: string;
	basePath: string;
	domain: string;
	username: string;
	password: string;
	rootPath: string;
}

const emptyForm: FormState = {
	name: "",
	driver: "smb",
	host: "",
	port: "445",
	share: "",
	basePath: "",
	domain: "",
	username: "",
	password: "",
	rootPath: "",
};

function fromConnection(connection: ConnectionSummary | null): FormState {
	if (!connection) return emptyForm;
	return {
		name: connection.name,
		driver: connection.driver,
		host: connection.host ?? "",
		port: String(connection.port ?? 445),
		share: connection.share ?? "",
		basePath: connection.basePath ?? "",
		domain: connection.domain ?? "",
		username: connection.username ?? "",
		password: "",
		rootPath: connection.rootPath ?? "",
	};
}

export function ConnectionModal({
	open,
	onClose,
	connection,
	onSaved,
}: {
	open: boolean;
	onClose: () => void;
	connection: ConnectionSummary | null;
	onSaved: () => void;
}) {
	const [form, setForm] = useState<FormState>(emptyForm);
	const [error, setError] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const [testing, setTesting] = useState(false);
	const [testResult, setTestResult] = useState<ConnectionTestResult | null>(
		null,
	);

	useEffect(() => {
		if (!open) return;
		setForm(fromConnection(connection));
		setError(null);
		setTestResult(null);
		setSaving(false);
		setTesting(false);
	}, [open, connection]);

	function update<K extends keyof FormState>(key: K, value: FormState[K]) {
		setForm((current) => ({ ...current, [key]: value }));
		setTestResult(null);
	}

	function payload() {
		return {
			id: connection?.id,
			name: form.name.trim(),
			driver: form.driver,
			host: form.driver === "smb" ? form.host.trim() : undefined,
			port: form.driver === "smb" ? Number(form.port || 445) : undefined,
			share: form.driver === "smb" ? form.share.trim() : undefined,
			basePath: form.basePath.trim() || undefined,
			domain:
				form.driver === "smb" ? form.domain.trim() || undefined : undefined,
			username: form.driver === "smb" ? form.username.trim() : undefined,
			password:
				form.driver === "smb" && form.password ? form.password : undefined,
			rootPath: form.driver === "local" ? form.rootPath.trim() : undefined,
		};
	}

	async function handleTest() {
		setError(null);
		setTesting(true);
		setTestResult(null);
		try {
			const result = await testDraftConnectionFn({ data: payload() });
			setTestResult(result);
		} catch {
			setTestResult({
				ok: false,
				latencyMs: 0,
				message: "The test could not run. Check the fields and try again.",
			});
		} finally {
			setTesting(false);
		}
	}

	async function handleSave(event: React.FormEvent) {
		event.preventDefault();
		setError(null);
		setSaving(true);
		try {
			const result = await saveConnectionFn({ data: payload() });
			if (!result.ok) {
				setError(result.error);
				setSaving(false);
				return;
			}
			toast.success(
				connection ? "Connection updated" : "Connection added",
				result.data.name,
			);
			onSaved();
			onClose();
		} catch {
			setError("Could not save the connection. Try again.");
			setSaving(false);
		}
	}

	return (
		<Modal
			open={open}
			onClose={onClose}
			title={connection ? "Edit connection" : "Add connection"}
			description={
				connection
					? "Update how this gateway reaches the share. Paths stay the same."
					: "Register an SMB share or a local folder that this gateway can reach."
			}
			size="lg"
			footer={
				<div className="flex w-full flex-wrap items-center justify-between gap-2">
					<Button
						type="button"
						variant="secondary"
						onClick={handleTest}
						loading={testing}
					>
						{testing ? null : <Server className="h-4 w-4" />}
						Test connection
					</Button>
					<div className="flex items-center gap-2">
						<Button type="button" variant="ghost" onClick={onClose}>
							Cancel
						</Button>
						<Button
							type="submit"
							form="connection-form"
							variant="primary"
							loading={saving}
						>
							{connection ? "Save changes" : "Add connection"}
						</Button>
					</div>
				</div>
			}
		>
			<form id="connection-form" onSubmit={handleSave} className="space-y-4">
				<div>
					<p className="text-[13px] font-medium text-slate-700">
						Connection type
					</p>
					<div className="mt-2 grid grid-cols-2 gap-2">
						{(
							[
								{
									value: "smb",
									label: "SMB share",
									detail: "Remote file server",
									icon: HardDrive,
								},
								{
									value: "local",
									label: "Local folder",
									detail: "Demo or bind mount",
									icon: Server,
								},
							] as const
						).map((option) => (
							<button
								key={option.value}
								type="button"
								onClick={() => update("driver", option.value)}
								className={cn(
									"flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors",
									form.driver === option.value
										? "border-teal-600 bg-teal-50/60 ring-1 ring-inset ring-teal-600/20"
										: "border-slate-200 bg-white hover:bg-slate-50",
								)}
							>
								<option.icon
									className={cn(
										"mt-0.5 h-4 w-4",
										form.driver === option.value
											? "text-teal-700"
											: "text-slate-400",
									)}
								/>
								<span>
									<span className="block text-[12px] font-medium text-slate-900">
										{option.label}
									</span>
									<span className="block text-[11px] text-slate-500">
										{option.detail}
									</span>
								</span>
								{form.driver === option.value ? (
									<Check className="ml-auto h-3.5 w-3.5 text-teal-700" />
								) : null}
							</button>
						))}
					</div>
				</div>

				<Field label="Display name" htmlFor="connection-name">
					<Input
						id="connection-name"
						value={form.name}
						onChange={(event) => update("name", event.target.value)}
						placeholder="Team share"
						required
						maxLength={80}
					/>
				</Field>

				{form.driver === "smb" ? (
					<>
						<div className="grid gap-4 sm:grid-cols-[1fr_120px]">
							<Field
								label="Host"
								htmlFor="connection-host"
								hint="Host name or IP address of the SMB server."
							>
								<Input
									id="connection-host"
									value={form.host}
									onChange={(event) => update("host", event.target.value)}
									placeholder="fileserver.office.lan"
									required
									autoCapitalize="none"
									spellCheck={false}
								/>
							</Field>
							<Field label="Port" htmlFor="connection-port">
								<Input
									id="connection-port"
									value={form.port}
									onChange={(event) => update("port", event.target.value)}
									inputMode="numeric"
									placeholder="445"
								/>
							</Field>
						</div>

						<div className="grid gap-4 sm:grid-cols-2">
							<Field label="Share name" htmlFor="connection-share">
								<Input
									id="connection-share"
									value={form.share}
									onChange={(event) => update("share", event.target.value)}
									placeholder="team"
									required
									spellCheck={false}
								/>
							</Field>
							<Field
								label="Base path"
								htmlFor="connection-base"
								optional
								hint="Subfolder inside the share."
							>
								<Input
									id="connection-base"
									value={form.basePath}
									onChange={(event) => update("basePath", event.target.value)}
									placeholder="Projects/Design"
									spellCheck={false}
								/>
							</Field>
						</div>

						<div className="grid gap-4 sm:grid-cols-2">
							<Field
								label="Domain"
								htmlFor="connection-domain"
								optional
								hint="Workgroup or AD domain."
							>
								<Input
									id="connection-domain"
									value={form.domain}
									onChange={(event) => update("domain", event.target.value)}
									placeholder="OFFICE"
									autoCapitalize="characters"
									spellCheck={false}
								/>
							</Field>
							<Field label="Username" htmlFor="connection-username">
								<Input
									id="connection-username"
									value={form.username}
									onChange={(event) => update("username", event.target.value)}
									placeholder="svc-owncloud"
									required
									autoComplete="off"
									spellCheck={false}
								/>
							</Field>
						</div>

						<Field
							label="Password"
							htmlFor="connection-password"
							hint={
								connection
									? "Leave blank to keep the stored password."
									: "Encrypted with AES-256-GCM before it touches the database."
							}
						>
							<Input
								id="connection-password"
								type="password"
								value={form.password}
								onChange={(event) => update("password", event.target.value)}
								placeholder={
									connection ? "••••••••" : "Service account password"
								}
								autoComplete="new-password"
							/>
						</Field>
					</>
				) : (
					<Field
						label="Folder path"
						htmlFor="connection-root"
						hint="An absolute path inside the container. Mount it as a volume in docker compose."
					>
						<Input
							id="connection-root"
							value={form.rootPath}
							onChange={(event) => update("rootPath", event.target.value)}
							placeholder="/data/demo"
							required
							spellCheck={false}
						/>
					</Field>
				)}

				{error ? (
					<div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-relaxed text-rose-700">
						<X className="mt-0.5 h-3.5 w-3.5 shrink-0" />
						{error}
					</div>
				) : null}

				{testResult ? (
					<div
						className={cn(
							"flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs leading-relaxed",
							testResult.ok
								? "border-emerald-200 bg-emerald-50 text-emerald-700"
								: "border-rose-200 bg-rose-50 text-rose-700",
						)}
					>
						{testResult.ok ? (
							<Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
						) : (
							<AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
						)}
						{testResult.message}
					</div>
				) : null}
			</form>
		</Modal>
	);
}
