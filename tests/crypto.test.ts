import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

process.env.SMB2GO_SECRET = "test-secret-that-is-long-enough";
process.env.SMB2GO_DATA_DIR = mkdtempSync(path.join(tmpdir(), "smb2go-crypto-"));

const {
	decryptSecret,
	encryptSecret,
	hashPassword,
	hashToken,
	passwordNeedsUpgrade,
	randomToken,
	verifyPassword,
} = await import("../src/server/crypto");

test("passwords hash and verify with scrypt", async () => {
	const stored = await hashPassword("correct horse battery staple");
	assert.match(stored, /^scrypt\$/);
	assert.equal(await verifyPassword("correct horse battery staple", stored), true);
	assert.equal(await verifyPassword("wrong password", stored), false);
	assert.notEqual(
		await hashPassword("same password"),
		await hashPassword("same password"),
	);
});

test("older scrypt parameters are flagged for rehashing", async () => {
	const current = await hashPassword("password-value");
	assert.equal(passwordNeedsUpgrade(current), false);
	assert.equal(
		passwordNeedsUpgrade("scrypt$16384$8$1$c2FsdA$aGFzaA"),
		true,
	);
	assert.equal(passwordNeedsUpgrade("not-a-hash"), true);
});

test("secrets round-trip through AES-256-GCM", () => {
	const ciphertext = encryptSecret("s3cret\\share password");
	assert.match(ciphertext, /^v1\./);
	assert.equal(decryptSecret(ciphertext), "s3cret\\share password");
	assert.notEqual(encryptSecret("same"), encryptSecret("same"));
});

test("tampered secrets are rejected", () => {
	const ciphertext = encryptSecret("value");
	const parts = ciphertext.split(".");
	parts[3] = `${parts[3].slice(0, -2)}AA`;
	assert.throws(() => decryptSecret(parts.join(".")), /could not be decrypted/);
});

test("tokens are unique and hash deterministically", () => {
	const a = randomToken(16);
	const b = randomToken(16);
	assert.notEqual(a, b);
	assert.equal(hashToken(a), hashToken(a));
	assert.notEqual(hashToken(a), hashToken(b));
});
