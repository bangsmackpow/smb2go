import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

process.env.SMB2GO_DATA_DIR = mkdtempSync(path.join(tmpdir(), "smb2go-setup-"));

const {
	clearSetupToken,
	ensureSetupToken,
	verifySetupToken,
} = await import("../src/server/setup-token");

test("generates and verifies a first-run token", () => {
	const token = ensureSetupToken();
	assert.ok(token.length >= 16);
	assert.doesNotThrow(() => verifySetupToken(token));
	assert.throws(() => verifySetupToken("wrong-token"), /not correct/);
	assert.throws(() => verifySetupToken(""), /not correct/);
});

test("keeps the token stable until setup clears it", () => {
	const first = ensureSetupToken();
	const second = ensureSetupToken();
	assert.equal(first, second);
	clearSetupToken();
	assert.notEqual(ensureSetupToken(), first);
});

test("an environment token takes precedence", () => {
	process.env.SMB2GO_SETUP_TOKEN = "environment-token";
	assert.doesNotThrow(() => verifySetupToken("environment-token"));
	assert.throws(() => verifySetupToken("wrong"), /not correct/);
	delete process.env.SMB2GO_SETUP_TOKEN;
});
