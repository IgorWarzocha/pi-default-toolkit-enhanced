import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import type { TextContent, ImageContent } from "@mariozechner/pi-ai";
import { detectBashWriteViolation } from "../bash-guard.js";

const BASH_READ_PATTERNS = [
  /^(?:\s*(?:[A-Za-z_][A-Za-z0-9_]*=\S+\s+)*)?(?:cat|head|tail|less|more|nl)\b/,
  /^(?:\s*(?:[A-Za-z_][A-Za-z0-9_]*=\S+\s+)*)?sed\b(?=.*(?:^|\s)-n(?:\s|$))(?=.*\bp(?:\s|$|'|"))/, 
];

const BASH_NUDGE = "Note: You SHOULD use read for file inspection because it provides multi-file reads, offset/limit, and in-file search. You SHOULD NOT use bash for file inspection when read can access the target files.";
const SEARCH_NUDGE = "Note: 'explore' is the preferred code search tool (ripgrep, grouped file:line hits, zero KV-cache cost). Use bash rg/grep only when explore cannot express what you need (e.g. context lines with -A/-B/-C or fixed-string mode).";
const WRITE_NUDGE = "Note: You SHOULD use apply_patch for file modifications. Bash write/destructive patterns are discouraged for reliability.";
const BATCH_NUDGE = "Note: You SHOULD batch related file inspections into one read call (array input) instead of one-file-at-a-time reads.";

function matchesBashRead(command: string): boolean {
  const chains = command.trim().split(/&&|\|\||;/g).map((value) => value.trim()).filter(Boolean);
  for (const chain of chains) {
    const first = chain.split("|")[0].trim();
    if (BASH_READ_PATTERNS.some((pattern) => pattern.test(first))) return true;
  }
  return false;
}

const BASH_SEARCH_PATTERN = /^(?:\s*(?:[A-Za-z_][A-Za-z0-9_]*=\S+\s+)*)?(?:rg|grep|egrep|fgrep)\b/;

function matchesBashSearch(command: string): boolean {
  const chains = command.trim().split(/&&|\|\||;/g).map((value) => value.trim()).filter(Boolean);
  for (const chain of chains) {
    const first = chain.split("|")[0].trim();
    if (BASH_SEARCH_PATTERN.test(first)) return true;
  }
  return false;
}

function isSingleReadResult(details: unknown): boolean {
  if (typeof details !== "object" || details === null) return false;
  const record = details as Record<string, unknown>;
  if (!Array.isArray(record.files)) return false;
  return record.files.length === 1;
}

export function setupReadGuard(pi: ExtensionAPI) {
  pi.on("tool_call", (event, ctx) => {
    if ((event.toolName === "read" || event.toolName === "apply_patch") && ctx.hasUI) {
      ctx.ui.setToolsExpanded(false);
    }
  });

  pi.on("tool_result", (event, ctx) => {
    if ((event.toolName === "read" || event.toolName === "apply_patch") && ctx.hasUI) {
      ctx.ui.setToolsExpanded(false);
    }

    if (event.toolName === "bash" && !event.isError && event.input) {
      const command = (event.input.command as string) ?? "";
      const additions: string[] = [];
      if (matchesBashRead(command)) additions.push(BASH_NUDGE);
      if (matchesBashSearch(command)) additions.push(SEARCH_NUDGE);
      if (detectBashWriteViolation(command)) additions.push(WRITE_NUDGE);
      if (additions.length > 0) {
        const existing: (TextContent | ImageContent)[] = Array.isArray(event.content) ? event.content : [];
        return {
          content: [...existing, { type: "text" as const, text: `\n${additions.join("\n")}` }],
        };
      }
    }

    if (event.toolName === "read" && !event.isError && isSingleReadResult(event.details)) {
      const existing: (TextContent | ImageContent)[] = Array.isArray(event.content) ? event.content : [];
      return {
        content: [...existing, { type: "text" as const, text: `\n${BATCH_NUDGE}` }],
      };
    }
  });
}
