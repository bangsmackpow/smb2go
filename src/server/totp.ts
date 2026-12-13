import {
	createHmac,
	randomBytes,
	randomInt,
	timingSafeEqual,
} from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DEFAULT_PERIOD_SECONDS = 30;
const DEFAULT_DIGITS = 6;

export function base32Encode(input: Buffer): string {
	let bits = 0;
	let value = 0;
	let output = "";
	for (const byte of input) {
		value = (value << 8) | byte;
		bits += 8;
		while (bits >= 5) {
			output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
			bits -= 5;
		}
	}
	if (bits > 0) {
		output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
	}
	return output;
}

export function base32Decode(input: string): Buffer {
	const normalized = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
	let bits = 0;
	let value = 0;
	const output: number[] = [];
	for (const char of normalized) {
		const index = BASE32_ALPHABET.indexOf(char);
		if (index === -1) continue;
		value = (value << 5) | index;
		bits += 5;
		if (bits >= 8) {
			output.push((value >>> (bits - 8)) & 0xff);
			bits -= 8;
		}
	}
	return Buffer.from(output);
}

export function generateTotpSecret(): string {
	return base32Encode(randomBytes(20));
}

export function currentTotpStep(at = Date.now()): number {
	return Math.floor(at / 1000 / DEFAULT_PERIOD_SECONDS);
}

export function totpCode(
	secret: string,
	step: number,
	digits = DEFAULT_DIGITS,
): string {
	const key = base32Decode(secret);
	const counter = Buffer.alloc(8);
	counter.writeBigUInt64BE(BigInt(step));
	const digest = createHmac("sha1", key).update(counter).digest();
	const offset = digest[digest.length - 1] & 0x0f;
	const binary =
		((digest[offset] & 0x7f) << 24) |
		((digest[offset + 1] & 0xff) << 16) |
		((digest[offset + 2] & 0xff) << 8) |
		(digest[offset + 3] & 0xff);
	const modulo = 10 ** digits;
	return String(binary % modulo).padStart(digits, "0");
}

export function verifyTotpCode(
	secret: string,
	input: string,
	options?: { at?: number; window?: number; digits?: number },
): { valid: boolean; step: number | null } {
	const digits = options?.digits ?? DEFAULT_DIGITS;
	const code = input.replace(/\s+/g, "");
	if (!new RegExp(`^\\d{${digits}}$`).test(code)) {
		return { valid: false, step: null };
	}
	const current = currentTotpStep(options?.at);
	const window = options?.window ?? 1;
	for (let offset = -window; offset <= window; offset += 1) {
		const step = current + offset;
		const expected = totpCode(secret, step, digits);
		const expectedBuffer = Buffer.from(expected);
		const actualBuffer = Buffer.from(code);
		if (
			expectedBuffer.length === actualBuffer.length &&
			timingSafeEqual(expectedBuffer, actualBuffer)
		) {
			return { valid: true, step };
		}
	}
	return { valid: false, step: null };
}

export function totpUri(
	email: string,
	secret: string,
	issuer = "smb2go",
): string {
	const label = `${issuer}:${email}`;
	const params = new URLSearchParams({
		secret,
		issuer,
		algorithm: "SHA1",
		digits: String(DEFAULT_DIGITS),
		period: String(DEFAULT_PERIOD_SECONDS),
	});
	return `otpauth://totp/${encodeURIComponent(label)}?${params.toString()}`;
}

export function generateRecoveryCodes(count = 10): string[] {
	const codes: string[] = [];
	for (let index = 0; index < count; index += 1) {
		let raw = "";
		for (let char = 0; char < 10; char += 1) {
			raw += RECOVERY_ALPHABET[randomInt(0, RECOVERY_ALPHABET.length)];
		}
		codes.push(`${raw.slice(0, 5)}-${raw.slice(5)}`);
	}
	return codes;
}

export function normalizeRecoveryCode(input: string): string {
	return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function looksLikeTotpCode(input: string): boolean {
	return /^\d{6}$/.test(input.trim());
}
