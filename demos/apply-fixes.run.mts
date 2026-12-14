// Repro harness for the apply_patch fixes in commits a2dc102 / dfc0268.
//
// Usage:
//   TA=/path/to/toolkit npx tsx demos/apply-fixes.run.mts <scenario>
//
// Compare a pre-fix checkout (e.g. `git worktree add /tmp/tk-before a2dc102^`
// plus @mariozechner/* -> @earendil-works/* node_modules shims) against HEAD.
// Scenarios: 1-collapse-empty, 2-blank-context, 3-file-start, 4-indent,
// 5-wrapped-blank, 6-line-number-error.

const TA = process.env.TA!;
const { parsePatch } = await import(TA + "/src/apply/parser.ts");
const { applyHunks } = await import(TA + "/src/apply/index.ts");
const fs = await import("node:fs/promises");
const path = await import("node:path");

type Scenario = { file: string; content: string; patch: string };

const scenarios: Record<string, Scenario> = {
  // FIX 1: collapseEmpty destroyed PEP8 double blank lines file-wide after every edit
  "1-collapse-empty": {
    file: "config.py",
    content: [
      "import os",
      "",
      "",
      "def load_config(path):",
      "    with open(path) as f:",
      "        return f.read()",
      "",
      "",
      'def save_config(path, data):',
      '    with open(path, "w") as f:',
      "        f.write(data)",
      "",
    ].join("\n"),
    patch: [
      "*** Begin Patch",
      "*** Update File: config.py",
      "@@",
      " def load_config(path):",
      "-    with open(path) as f:",
      "-        return f.read()",
      "+    with open(path, timeout=5) as f:",
      "+        return f.read()",
      "*** End Patch",
    ].join("\n"),
  },

  // FIX 2: bare blank line inside hunk body was dropped from oldLines (parser)
  "2-blank-context": {
    file: "mod.py",
    content: [
      "def a():",
      "    pass",
      "",
      "def b():",
      "    pass",
      "",
    ].join("\n"),
    patch: [
      "*** Begin Patch",
      "*** Update File: mod.py",
      "@@",
      " def a():",
      "     pass",
      "",
      " def b():",
      '     pass  # renamed',
      "*** End Patch",
    ].join("\n"),
  },

  // FIX 3: unanchored hunk w/ 2 context lines -> overlap healing spliced the
  // 2nd context line out of oldLines, breaking contiguity ("Failed to locate
  // expected block near line 1")
  "3-file-start": {
    file: "script.py",
    content: [
      "#!/usr/bin/env python3",
      "# -*- coding: utf-8 -*-",
      "import sys",
      "",
    ].join("\n"),
    patch: [
      "*** Begin Patch",
      "*** Update File: script.py",
      "@@",
      " #!/usr/bin/env python3",
      " # -*- coding: utf-8 -*-",
      "-import sys",
      "+import sys, os",
      "*** End Patch",
    ].join("\n"),
  },

  // FIX 4: paired replacement where model kept indentation on one line
  // deliberately; old code re-indented the unindented line from the old template
  "4-indent": {
    file: "dedent.py",
    content: [
      "def f(x):",
      "    if x:",
      "        return 1",
      "    return 2",
      "",
    ].join("\n"),
    patch: [
      "*** Begin Patch",
      "*** Update File: dedent.py",
      "@@ -3,2 +3,2 @@",
      "-        return 1",
      "-    return 2",
      "+        return 1",
      "+return 3",
      "*** End Patch",
    ].join("\n"),
  },

  // FIX 5: wrapped-line merge swallowed spans containing blank lines
  "5-wrapped-blank": {
    file: "wrap.py",
    content: [
      "def foo():",
      "    pass",
      "",
    ].join("\n"),
    patch: [
      "*** Begin Patch",
      "*** Update File: wrap.py",
      "@@",
      " def foo():",
      "-    pass",
      "+",
      "+def bar():",
      "+    pass",
      "*** End Patch",
    ].join("\n"),
  },

  // FIX 6 (dfc0268): LINE NUMBER ERROR now explains original-line-number semantics
  "6-line-number-error": {
    file: "short.py",
    content: ["x = 1", "y = 2", "z = 3", ""].join("\n"),
    patch: [
      "*** Begin Patch",
      "*** Update File: short.py",
      "@@ -99,1 +99,1 @@",
      "-x = 1",
      "+x = 42",
      "*** End Patch",
    ].join("\n"),
  },
};

const sc = scenarios[process.argv[2]!];
if (!sc) {
  console.error("unknown scenario");
  process.exit(1);
}
const dir = await fs.mkdtemp("/tmp/demo-sc-");
await fs.writeFile(path.join(dir, sc.file), sc.content);
try {
  const hunks = parsePatch(sc.patch);
  const summary = await applyHunks(dir, hunks);
  for (const f of summary.failed) {
    console.log("FAILED: " + f.error);
  }
  process.stdout.write(await fs.readFile(path.join(dir, sc.file), "utf8"));
} catch (e) {
  console.log("ERROR: " + (e as Error).message);
}
