 1:a0|# AGENTS

 This document applies to `pi-extensions-dev/pi-hash/`.

 ## Structure

 - `index.ts`: Extension registration and tool/guard setup.
 - `src/apply/`: Relocation engine, hunk parsing, and healing.
 - `src/apply/path-utils.ts`: patch paths resolve against `ctx.cwd` (session cwd); absolute paths pass through unchanged.
 - `src/read/`: Hashed read tool and grep executor.
 - `src/shared/`: Normalized FNV-1a/xxHash32 hashing.
 - `src/bash-guard.ts`: Safety interception for shell writes.

## Rules
- The agent MUST NOT run tests proactively.
- The agent MAY run tests ONLY upon explicit user request.

## Development

- Run source directly with `npx tsx` (Node's type-stripping fails: no `.js` -> `.ts`
  import remapping, TS parameter properties rejected).
- Imports use `@mariozechner/pi-*`; pi >= 1.10 ships the renamed `@earendil-works/pi-*`.
  Shim via symlinks in a parent `node_modules/@mariozechner/` dir (outside the repo,
  so `pi update`'s node_modules wipe is unaffected).
- Repro harness for the apply_patch fixes (a2dc102/dfc0268):
  `TA=<toolkit-dir> npx tsx demos/apply-fixes.run.mts <scenario>`.

## Inter-Session Communication Protocol

- The agent MUST use `send_to_session` for cross-session communication.
- The agent MUST target the peer via `sessionName` or `sessionId`.
- The agent SHOULD send one message per request with `wait_until: "turn_end"` when a response is required.
- The agent MUST NOT send a duplicate follow-up prompt solely to fetch the same completion.
- The agent SHOULD NOT chain a second `send_to_session` call after a successful `turn_end` response.
- The agent MAY use `get_message` or `get_summary` only when explicit polling is required.
- The agent MUST use `list_sessions` only for discovery when the target identity is unknown.
