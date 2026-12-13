import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

process.env.SMB2GO_DATA_DIR = mkdtempSync(path.join(tmpdir(), "smb2go-rate-"));
process.env.SMB2GO_DEMO = "0";
process.env.SMB2GO_SETUP_TOKEN = "test-setup-token";

const { clearRateLimit, inspectRateLimit, registerRateLimitFailure } =
	await import("../src/server/rate-limit");

test("rate limits block after the configured number of failures", () => {
	const key = `test:${Date.now()}`;
	assert.equal(inspectRateLimit(key, 2).allowed, true);

	registerRateLimitFailure(key, 60);
	const afterOne = inspectRateLimit(key, 2);
	assert.equal(afterOne.allowed, true);
	assert.equal(afterOne.remaining, 1);

	registerRateLimitFailure(key, 60);
	const afterTwo = inspectRateLimit(key, 2);
	assert.equal(afterTwo.allowed, false);
	assert.ok(afterTwo.retryAfterSeconds > 0);

	clearRateLimit(key);
	assert.equal(inspectRateLimit(key, 2).allowed, true);
});
