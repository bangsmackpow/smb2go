import assert from "node:assert/strict";
import { test } from "node:test";
import {
	base32Decode,
	base32Encode,
	generateRecoveryCodes,
	generateTotpSecret,
	looksLikeTotpCode,
	normalizeRecoveryCode,
	totpCode,
	totpUri,
	verifyTotpCode,
} from "../src/server/totp";

const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));

test("RFC 6238 SHA-1 test vectors match", () => {
	const vectors: [number, string][] = [
		[59, "94287082"],
		[1111111109, "07081804"],
		[1111111111, "14050471"],
		[1234567890, "89005924"],
		[2000000000, "69279037"],
		[20000000000, "65353130"],
	];
	for (const [timestamp, expected] of vectors) {
		const step = Math.floor(timestamp / 30);
		assert.equal(totpCode(RFC_SECRET, step, 8), expected);
	}
});

test("base32 secrets round-trip", () => {
	const secret = generateTotpSecret();
	assert.match(secret, /^[A-Z2-7]{32}$/);
	assert.equal(base32Decode(secret).length, 20);
	assert.equal(base32Encode(Buffer.from("hello world")), "NBSWY3DPEB3W64TMMQ");
});

test("verification uses a +/- one-step window and rejects bad input", () => {
	const at = 59_000;
	assert.equal(verifyTotpCode(RFC_SECRET, "287082", { at }).valid, true);
	assert.equal(
		verifyTotpCode(RFC_SECRET, "94287082", { at }).valid,
		false,
	);
	assert.equal(verifyTotpCode(RFC_SECRET, "abcdef", { at }).valid, false);
	assert.equal(verifyTotpCode(RFC_SECRET, "000000", { at }).valid, false);
});

test("recovery codes are single-use shaped and normalise", () => {
	const codes = generateRecoveryCodes(3);
	assert.equal(codes.length, 3);
	for (const code of codes) {
		assert.match(code, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
		assert.equal(normalizeRecoveryCode(code), code.replace("-", ""));
	}
});

test("otpauth URI contains the secret and issuer", () => {
	const uri = totpUri("alex@example.com", RFC_SECRET);
	assert.match(uri, /^otpauth:\/\/totp\//);
	assert.match(uri, /secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ/);
	assert.match(uri, /issuer=smb2go/);
	assert.equal(looksLikeTotpCode("123456"), true);
	assert.equal(looksLikeTotpCode("ABCDE-FGHJK"), false);
});
