import { writeFileSync, readFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import pc from "picocolors";
import { isWindows } from "../config/platform.js";
import { generateDiff, generateInlineDiff } from "./diff.js";
import { resolveProjectPath } from "./safety.js";
import { backupFile } from "./undo.js";

function normalizeForDisplay(p: string): string {
  return isWindows ? p.replace(/\\/g, "/") : p;
}

export async function writeFile(args: { path: string; content: string }): Promise<string> {
  const resolveResult = resolveProjectPath(args.path);
  if (!resolveResult.ok) return resolveResult.message;
  const filePath = resolveResult.path;

  const dir = dirname(filePath);
  if (dir && !existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  // Show diff if file already exists
  let diffPreview = "";
  if (existsSync(filePath)) {
    const oldContent = readFileSync(filePath, "utf-8");
    if (oldContent === args.content) {
      return `ℹ️ ${normalizeForDisplay(filePath)} — no changes needed`;
    }
    backupFile(filePath); // snapshot for revert_file (only after validation passes)
    diffPreview = "\n" + generateDiff(oldContent, args.content, normalizeForDisplay(filePath)) + "\n";
  } else {
    diffPreview = pc.dim(`  (new file: ${normalizeForDisplay(filePath)})`) + "\n";
  }

  writeFileSync(filePath, args.content, "utf-8");
  return `✅ Written to ${normalizeForDisplay(filePath)} (${args.content.length} chars)${diffPreview}`;
}

export async function editFile(args: {
  path: string;
  old_text: string;
  new_text: string;
  replace_all?: boolean;
}): Promise<string> {
  const resolveResult = resolveProjectPath(args.path);
  if (!resolveResult.ok) return resolveResult.message;
  const filePath = resolveResult.path;

  if (!existsSync(filePath)) {
    return `❌ File not found: ${normalizeForDisplay(filePath)}`;
  }
  const content = readFileSync(filePath, "utf-8");
  if (!content.includes(args.old_text)) {
    return "❌ Target text not found in file";
  }
  const occurrenceCount = content.split(args.old_text).length - 1;
  if (occurrenceCount > 1 && args.replace_all !== true) {
    return `❌ Target text matches ${occurrenceCount} places in ${normalizeForDisplay(filePath)} — include more surrounding context to make it unique, or set replace_all: true`;
  }
  backupFile(filePath); // snapshot for revert_file (only after validation passes)
  const replaceAll = args.replace_all === true;
  const updated = replaceAll
    ? content.split(args.old_text).join(args.new_text)
    : content.replace(args.old_text, args.new_text);
  const diffPreview = "\n" + generateInlineDiff(args.old_text, args.new_text, normalizeForDisplay(filePath)) + "\n";
  writeFileSync(filePath, updated, "utf-8");
  const note = replaceAll
    ? pc.dim(` (${occurrenceCount} occurrence(s) replaced)`)
    : "";
  return `✅ Edited ${normalizeForDisplay(filePath)}${note}${diffPreview}`;
}