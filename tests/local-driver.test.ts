import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import { LocalDriver } from "../src/server/storage/local";

async function fixture() {
	const root = await mkdtemp(path.join(tmpdir(), "smb2go-local-"));
	await mkdir(path.join(root, "Documents"));
	await writeFile(path.join(root, "Documents", "readme.txt"), "hello world");
	await writeFile(path.join(root, "notes.md"), "# Notes");
	return { root, driver: new LocalDriver(root) };
}

test("lists folders and files with metadata", async () => {
	const { root, driver } = await fixture();
	const entries = await driver.list("");
	const names = entries.map((entry) => entry.name).sort();
	assert.deepEqual(names, ["Documents", "notes.md"]);
	const docs = entries.find((entry) => entry.name === "Documents");
	assert.equal(docs?.type, "dir");
	const notes = entries.find((entry) => entry.name === "notes.md");
	assert.equal(notes?.type, "file");
	assert.equal(notes?.size, 7);
	assert.ok(notes?.modifiedAt);
	await rm(root, { recursive: true, force: true });
});

test("writes, reads, renames, and removes files", async () => {
	const { root, driver } = await fixture();
	await driver.write("Documents/new.txt", Readable.from(["streamed content"]));
	const target = path.join(root, "Documents", "new.txt");
	assert.equal(await readFile(target, "utf8"), "streamed content");

	const stream = await driver.read("Documents/new.txt");
	const chunks: Buffer[] = [];
	for await (const chunk of stream.stream) chunks.push(Buffer.from(chunk));
	assert.equal(Buffer.concat(chunks).toString("utf8"), "streamed content");

	await driver.rename("Documents/new.txt", "Documents/renamed.txt");
	assert.equal(await readFile(path.join(root, "Documents", "renamed.txt"), "utf8"), "streamed content");

	await driver.remove("Documents/renamed.txt", false);
	await assert.rejects(() => driver.stat("Documents/renamed.txt"));
	await rm(root, { recursive: true, force: true });
});

test("creates and recursively removes folders", async () => {
	const { root, driver } = await fixture();
	await driver.mkdir("Documents/Reports");
	await driver.write("Documents/Reports/q4.txt", Readable.from(["q4"]));
	await driver.remove("Documents/Reports", true);
	await assert.rejects(() => driver.list("Documents/Reports"));
	await rm(root, { recursive: true, force: true });
});

test("rejects path traversal and symlink escapes", async () => {
	const { root, driver } = await fixture();
	await assert.rejects(() => driver.read("../outside.txt"), /leave the shared folder/);
	await assert.rejects(() => driver.list("Documents/../../"), /leave the shared folder/);

	const outside = await mkdtemp(path.join(tmpdir(), "smb2go-outside-"));
	await writeFile(path.join(outside, "secret.txt"), "nope");
	await symlink(outside, path.join(root, "escape"));
	await assert.rejects(
		() => driver.read("escape/secret.txt"),
		/leave the shared folder/,
	);
	await rm(root, { recursive: true, force: true });
	await rm(outside, { recursive: true, force: true });
});

test("rename refuses to overwrite an existing target", async () => {
	const { root, driver } = await fixture();
	await assert.rejects(
		() => driver.rename("notes.md", "Documents/readme.txt"),
		/already exists/,
	);
	await rm(root, { recursive: true, force: true });
});
