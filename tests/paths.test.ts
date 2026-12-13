import assert from "node:assert/strict";
import { test } from "node:test";
import {
	assertEntryName,
	baseNameOf,
	isSameOrInside,
	joinPath,
	normalizePath,
	parentOf,
	toSmbPath,
} from "../src/server/paths";

test("normalizePath strips slashes, dots, and backslashes", () => {
	assert.equal(normalizePath("/Documents/Reports/"), "Documents/Reports");
	assert.equal(normalizePath("Documents\\Reports"), "Documents/Reports");
	assert.equal(normalizePath("./Documents//./Reports"), "Documents/Reports");
	assert.equal(normalizePath(""), "");
	assert.equal(normalizePath(null), "");
});

test("normalizePath rejects traversal and control characters", () => {
	assert.throws(() => normalizePath("../etc/passwd"), /leave the shared folder/);
	assert.throws(() => normalizePath("Documents/../../etc"), /leave the shared folder/);
	assert.throws(
		() => normalizePath(`Documents/${String.fromCharCode(1)}`),
		/invalid character/,
	);
});

test("assertEntryName validates SMB names", () => {
	assert.equal(assertEntryName("  Q4 budget.csv  "), "Q4 budget.csv");
	assert.throws(() => assertEntryName(""), /Enter a name/);
	assert.throws(() => assertEntryName("a/b"), /slashes/);
	assert.throws(() => assertEntryName("a\\b"), /slashes/);
	assert.throws(() => assertEntryName(".."), /not allowed/);
	assert.throws(() => assertEntryName("report."), /period/);
	assert.equal(assertEntryName("report "), "report");
});

test("joinPath, parentOf, and baseNameOf compose paths", () => {
	assert.equal(joinPath("Projects", "Design"), "Projects/Design");
	assert.equal(joinPath("", "Projects"), "Projects");
	assert.equal(joinPath("Projects", ""), "Projects");
	assert.equal(parentOf("Projects/Design/logo.svg"), "Projects/Design");
	assert.equal(parentOf("Projects"), "");
	assert.equal(baseNameOf("Projects/Design/logo.svg"), "logo.svg");
});

test("toSmbPath uses backslashes", () => {
	assert.equal(toSmbPath("Projects/Design"), "Projects\\Design");
	assert.equal(toSmbPath(""), "");
});

test("isSameOrInside prevents sibling prefix confusion", () => {
	assert.equal(isSameOrInside("Projects", "Projects/Design"), true);
	assert.equal(isSameOrInside("Projects", "Projects"), true);
	assert.equal(isSameOrInside("Projects", "Projects-old"), false);
	assert.equal(isSameOrInside("", "anything"), true);
});
