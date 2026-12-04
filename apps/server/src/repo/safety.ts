import { realpathSync } from "node:fs";
import { join, resolve, sep } from "node:path";

/**
 * Ingested repos are read-only data. Tools must never spawn, eval, import,
 * or dynamically load anything from the tree — only bounded UTF-8 reads.
 */

export class PathEscapeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PathEscapeError";
  }
}

/** Normalize a repo-relative path; reject absolute / `..` escapes. */
export function normalizeRelPath(rel: string): string {
  const cleaned = rel.replace(/\\/g, "/").replace(/^\/+/, "");
  const parts = cleaned.split("/").filter(Boolean);
  if (parts.some((p) => p === "..")) {
    throw new PathEscapeError(`Path escapes repo tree: ${rel}`);
  }
  if (cleaned.startsWith("/") || /^[a-zA-Z]:/.test(cleaned)) {
    throw new PathEscapeError(`Absolute paths are not allowed: ${rel}`);
  }
  return parts.join("/");
}

/**
 * Resolve `rel` under `treeRoot` and ensure the real path stays inside the tree.
 * Rejects symlink escapes that survived unpack.
 */
export function resolveInsideTree(treeRoot: string, rel: string): string {
  const safeRel = normalizeRelPath(rel);
  const rootResolved = resolve(treeRoot);
  const candidate = resolve(join(rootResolved, safeRel));
  const rootWithSep = rootResolved.endsWith(sep)
    ? rootResolved
    : rootResolved + sep;

  if (candidate !== rootResolved && !candidate.startsWith(rootWithSep)) {
    throw new PathEscapeError(`Path escapes repo tree: ${rel}`);
  }

  try {
    const realRoot = realpathSync(rootResolved);
    const realFile = realpathSync(candidate);
    const realRootSep = realRoot.endsWith(sep) ? realRoot : realRoot + sep;
    if (realFile !== realRoot && !realFile.startsWith(realRootSep)) {
      throw new PathEscapeError(`Symlink escapes repo tree: ${rel}`);
    }
    return realFile;
  } catch (err) {
    if (err instanceof PathEscapeError) throw err;
    // File may not exist yet — still return the jailed candidate path.
    return candidate;
  }
}

/** Defensive: refuse obviously executable / script extensions for tool reads. */
const BLOCKED_READ_EXT = new Set([
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".bat",
  ".cmd",
  ".com",
  ".msi",
  ".scr",
]);

export function assertReadableTextPath(rel: string): void {
  const base = normalizeRelPath(rel).split("/").pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot < 0) return;
  const ext = base.slice(dot).toLowerCase();
  if (BLOCKED_READ_EXT.has(ext)) {
    throw new PathEscapeError(`Refusing to read binary/executable: ${rel}`);
  }
}
