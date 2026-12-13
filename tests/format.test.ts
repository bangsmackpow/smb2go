import assert from "node:assert/strict";
import { test } from "node:test";
import { contentDisposition, mimeTypeOf, previewKindOf } from "../src/lib/files";
import { formatBytes } from "../src/lib/format";

test("formatBytes produces compact units", () => {
	assert.equal(formatBytes(0), "0 B");
	assert.equal(formatBytes(512), "512 B");
	assert.equal(formatBytes(1024), "1.00 KB");
	assert.equal(formatBytes(1536), "1.50 KB");
	assert.equal(formatBytes(10 * 1024 * 1024), "10.0 MB");
	assert.equal(formatBytes(null), "—");
});

test("mime types and preview kinds are inferred", () => {
	assert.match(mimeTypeOf("report.pdf"), /application\/pdf/);
	assert.match(mimeTypeOf("notes.md"), /text\/markdown/);
	assert.equal(mimeTypeOf("unknown.bin"), "application/octet-stream");
	assert.equal(previewKindOf("photo.JPG"), "image");
	assert.equal(previewKindOf("clip.mp4"), "video");
	assert.equal(previewKindOf("archive.zip"), "none");
});

test("content disposition escapes unsafe names", () => {
	const value = contentDisposition('Q4 "budget".csv', false);
	assert.match(value, /^attachment;/);
	assert.match(value, /filename="Q4 _budget_.csv"/);
	assert.match(value, /filename\*=UTF-8''/);
});
