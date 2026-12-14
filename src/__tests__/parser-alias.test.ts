import test from "node:test";
import assert from "node:assert";
import { parsePatch, canonicalizeSectionHeader } from "../apply/parser.js";

// Same convention as constants.ts: build the triple-star prefix from hex
// escapes so no source line contains the literal sequence the patch tool
// could misread as an envelope marker.
const M3 = "\x2a\x2a\x2a";

test("Codex alias: 'Add File' header produces a create hunk", () => {
  const hunks = parsePatch(
    [
      `${M3} Begin Patch`,
      `${M3} Add File: alias-create.txt`,
      "+hello from alias",
      `${M3} End Patch`,
    ].join("\n"),
  );
  assert.strictEqual(hunks.length, 1);
  assert.deepStrictEqual(hunks[0], {
    type: "create",
    filePath: "alias-create.txt",
    contents: "hello from alias\n",
  });
});

test("Codex alias: 'Update File' header produces an edit hunk", () => {
  const hunks = parsePatch(
    [
      `${M3} Begin Patch`,
      `${M3} Update File: alias-edit.txt`,
      "@@ one",
      "-two",
      "+TWO",
      " three",
      `${M3} End Patch`,
    ].join("\n"),
  );
  assert.strictEqual(hunks.length, 1);
  const hunk = hunks[0];
  assert.strictEqual(hunk?.type, "edit");
  if (hunk?.type !== "edit") return;
  assert.strictEqual(hunk.filePath, "alias-edit.txt");
  assert.strictEqual(hunk.chunks.length, 1);
  assert.deepStrictEqual(hunk.chunks[0].oldLines, ["two", "three"]);
  assert.deepStrictEqual(hunk.chunks[0].newLines, ["TWO", "three"]);
});

test("codex-style envelope: alias sections plus trailing End Patch parse cleanly", () => {
  const hunks = parsePatch(
    [
      `${M3} Begin Patch`,
      `${M3} Add File: one.txt`,
      "+one",
      `${M3} Update File: two.txt`,
      "@@",
      "-old",
      "+new",
      `${M3} End Patch`,
    ].join("\n"),
  );
  assert.strictEqual(hunks.length, 2);
  assert.strictEqual(hunks[0]?.type, "create");
  assert.strictEqual(hunks[1]?.type, "edit");
  assert.strictEqual(hunks[0]?.filePath, "one.txt");
  assert.strictEqual(hunks[1]?.filePath, "two.txt");
});

test("canonicalizeSectionHeader maps aliases only at header positions", () => {
  assert.strictEqual(canonicalizeSectionHeader(`${M3} Add File: a.txt`), `${M3} Create File: a.txt`);
  assert.strictEqual(canonicalizeSectionHeader(`${M3} Update File: b.txt`), `${M3} Edit File: b.txt`);
  assert.strictEqual(canonicalizeSectionHeader(`${M3} Delete File: c.txt`), `${M3} Delete File: c.txt`);
  assert.strictEqual(canonicalizeSectionHeader(`${M3} Move to: d.txt`), `${M3} Move to: d.txt`);
  // A content line is never a header: prefixed or embedded alias text is untouched.
  assert.strictEqual(
    canonicalizeSectionHeader(`- ${M3} Add File: a.txt`),
    `- ${M3} Add File: a.txt`,
  );
});
