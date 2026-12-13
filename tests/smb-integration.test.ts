import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { test } from "node:test";
import { SmbDriver, evictSmbClient } from "../src/server/storage/smb";

const enabled = process.env.SMB2GO_TEST_SMB === "1";
const host = process.env.SMB2GO_SMB_HOST ?? "127.0.0.1";
const port = Number(process.env.SMB2GO_SMB_PORT ?? 4455);
const share = process.env.SMB2GO_SMB_SHARE ?? "smb2go";
const username = process.env.SMB2GO_SMB_USER ?? "smb2go";
const password = process.env.SMB2GO_SMB_PASSWORD ?? "";
const domain = process.env.SMB2GO_SMB_DOMAIN ?? "WORKGROUP";
const runId = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
const root = `smb2go-it-${runId}`;
const connectionIds: string[] = [];

function client(overrides?: {
	password?: string;
	share?: string;
	basePath?: string;
}): SmbDriver {
	const connectionId = `smb-test-${connectionIds.length}-${runId}`;
	connectionIds.push(connectionId);
	return new SmbDriver({
		host,
		port,
		share: overrides?.share ?? share,
		basePath: overrides?.basePath ?? "",
		domain,
		username,
		password: overrides?.password ?? password,
		connectionId,
	});
}

async function readAll(stream: Readable): Promise<Buffer> {
	const chunks: Buffer[] = [];
	for await (const chunk of stream) chunks.push(Buffer.from(chunk));
	return Buffer.concat(chunks);
}

test(
	"SMB2/3 integration against Samba",
	{ skip: !enabled, timeout: 90_000 },
	async (t) => {
		const smb = client();

		await t.test("connects and lists the share root", async () => {
			await smb.test();
			const entries = await smb.list("");
			assert.ok(Array.isArray(entries));
		});

		await t.test("creates, reads, renames, and deletes a text file", async () => {
			await smb.mkdir(root);
			await smb.write(
				`${root}/notes.txt`,
				Readable.from(["hello from smb2go integration\n"]),
			);
			const stat = await smb.stat(`${root}/notes.txt`);
			assert.equal(stat.type, "file");
			assert.equal(stat.size, 30);

			const read = await readAll((await smb.read(`${root}/notes.txt`)).stream);
			assert.equal(read.toString("utf8"), "hello from smb2go integration\n");

			const listing = await smb.list(root);
			assert.equal(listing.some((entry) => entry.name === "notes.txt"), true);

			await smb.rename(`${root}/notes.txt`, `${root}/renamed.txt`);
			const renamed = await readAll(
				(await smb.read(`${root}/renamed.txt`)).stream,
			);
			assert.equal(renamed.toString("utf8"), "hello from smb2go integration\n");
		});

		await t.test("handles unicode file names", async () => {
			const name = `${root}/café-数据.txt`;
			const content = "unicode names survive SMB2\n";
			await smb.write(name, Readable.from([content]));
			const entries = await smb.list(root);
			assert.equal(entries.some((entry) => entry.name === "café-数据.txt"), true);
			const read = await readAll((await smb.read(name)).stream);
			assert.equal(read.toString("utf8"), content);
		});

		await t.test("streams a 1 MiB binary file intact", async () => {
			const payload = Buffer.alloc(1024 * 1024);
			for (let index = 0; index < payload.length; index += 1) {
				payload[index] = index % 251;
			}
			const expected = createHash("sha256").update(payload).digest("hex");
			await smb.write(`${root}/blob.bin`, Readable.from([payload]));
			const stat = await smb.stat(`${root}/blob.bin`);
			assert.equal(stat.size, payload.length);
			const read = await readAll((await smb.read(`${root}/blob.bin`)).stream);
			const actual = createHash("sha256").update(read).digest("hex");
			assert.equal(actual, expected);
		});

		await t.test("supports a base path and removes folders recursively", async () => {
			await smb.mkdir(`${root}/nested`);
			await smb.write(`${root}/nested/a.txt`, Readable.from(["a"]));
			await smb.mkdir(`${root}/nested/deeper`);
			await smb.write(`${root}/nested/deeper/b.txt`, Readable.from(["b"]));

			const nested = client({ basePath: `${root}/nested` });
			const rootListing = await nested.list("");
			assert.deepEqual(
				rootListing.map((entry) => entry.name).sort(),
				["a.txt", "deeper"],
			);
			const deeper = await nested.list("deeper");
			assert.equal(deeper[0]?.name, "b.txt");

			await smb.remove(`${root}/nested`, true);
			await assert.rejects(() => smb.list(`${root}/nested`));
		});

		await t.test("reconnects after the client cache is evicted", async () => {
			const first = await smb.list(root);
			evictSmbClient(connectionIds[0]);
			const second = await smb.list(root);
			assert.equal(second.length, first.length);
		});

		await t.test("rejects bad credentials and unknown shares", async () => {
			const bad = client({ password: "definitely-wrong-password" });
			await assert.rejects(() => bad.test(), /credentials|rejected|logon/i);
			const missing = client({ share: "does-not-exist" });
			await assert.rejects(() => missing.test(), /share|not found|could not/i);
		});

		await t.test("cleans up the test tree", async () => {
			await smb.remove(root, true).catch(() => undefined);
		});

		for (const connectionId of connectionIds) {
			evictSmbClient(connectionId);
		}
	},
);
