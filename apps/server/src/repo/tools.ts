import { readFile } from "node:fs/promises";
import { getLatestMeta, repoPaths, type RepoMeta } from "./cache.js";
import { buildFtsIndex, ftsIndexExists, searchFts } from "./fts.js";
import { REPO_LIMITS } from "./limits.js";
import {
  PathEscapeError,
  assertReadableTextPath,
  normalizeRelPath,
  resolveInsideTree,
} from "./safety.js";
import {
  buildSymbolMap,
  findSymbolsByName,
  loadSymbolMap,
  symbolMapExists,
} from "./symbols.js";

export type ToolOk<T> = { ok: true; data: T };
export type ToolErr = { ok: false; message: string };
export type ToolResult<T> = ToolOk<T> | ToolErr;

function requireMeta(repoId: string): ToolResult<RepoMeta> {
  const meta = getLatestMeta(repoId);
  if (!meta || meta.status !== "ready") {
    return {
      ok: false,
      message: "Repo is not indexed yet. Call POST /api/repos first.",
    };
  }
  return { ok: true, data: meta };
}

function treeRoot(meta: RepoMeta): string {
  return repoPaths(meta.owner, meta.repo, meta.sha).treeDir;
}

export function listFiles(
  repoId: string,
  pathPrefix = "",
): ToolResult<{ paths: string[]; total: number }> {
  const meta = requireMeta(repoId);
  if (!meta.ok) return meta;
  const prefix = pathPrefix.replace(/\\/g, "/").replace(/^\/+/, "");
  const paths = meta.data.files
    .map((f) => f.path)
    .filter((p) => (prefix ? p === prefix || p.startsWith(prefix + "/") : true))
    .slice(0, 200);
  return {
    ok: true,
    data: { paths, total: paths.length },
  };
}

export async function readRepoFile(
  repoId: string,
  path: string,
  startLine = 1,
  endLine?: number,
): Promise<
  ToolResult<{ path: string; startLine: number; endLine: number; content: string }>
> {
  const meta = requireMeta(repoId);
  if (!meta.ok) return meta;

  let rel: string;
  try {
    rel = normalizeRelPath(path);
    assertReadableTextPath(rel);
  } catch (err) {
    return {
      ok: false,
      message: err instanceof PathEscapeError ? err.message : "Invalid path",
    };
  }

  const known = meta.data.files.some((f) => f.path === rel);
  if (!known) {
    return { ok: false, message: `File not found in index: ${rel}` };
  }

  let abs: string;
  try {
    abs = resolveInsideTree(treeRoot(meta.data), rel);
  } catch (err) {
    return {
      ok: false,
      message: err instanceof PathEscapeError ? err.message : "Invalid path",
    };
  }

  let text: string;
  try {
    // Read-only UTF-8 — never spawn/eval/import from the tree.
    text = await readFile(abs, "utf8");
  } catch {
    return { ok: false, message: `Could not read file: ${rel}` };
  }

  const lines = text.split(/\r?\n/);
  const start = Math.max(1, startLine);
  const end = Math.min(
    lines.length,
    endLine ?? start + REPO_LIMITS.maxReadLines - 1,
  );
  if (end < start) {
    return { ok: false, message: "Invalid line range" };
  }
  if (end - start + 1 > REPO_LIMITS.maxReadLines) {
    return {
      ok: false,
      message: `Read limited to ${REPO_LIMITS.maxReadLines} lines`,
    };
  }

  const content = lines.slice(start - 1, end).join("\n");
  return {
    ok: true,
    data: { path: rel, startLine: start, endLine: end, content },
  };
}

export async function searchRepo(
  repoId: string,
  query: string,
): Promise<
  ToolResult<{
    hits: Array<{ path: string; line: number; text: string }>;
  }>
> {
  const meta = requireMeta(repoId);
  if (!meta.ok) return meta;
  const q = query.trim();
  if (!q) return { ok: false, message: "Empty search query" };

  const paths = repoPaths(meta.data.owner, meta.data.repo, meta.data.sha);
  if (!ftsIndexExists(paths.ftsPath)) {
    buildFtsIndex(paths.treeDir, meta.data.files, paths.ftsPath);
  }

  const hits = searchFts(paths.ftsPath, q, REPO_LIMITS.maxSearchHits);
  return { ok: true, data: { hits } };
}

export async function findDefinition(
  repoId: string,
  symbol: string,
): Promise<
  ToolResult<{
    symbol: string;
    hits: Array<{ path: string; line: number; text: string; kind?: string }>;
  }>
> {
  const meta = requireMeta(repoId);
  if (!meta.ok) return meta;
  const name = symbol.trim();
  if (!name) return { ok: false, message: "Empty symbol" };

  const paths = repoPaths(meta.data.owner, meta.data.repo, meta.data.sha);
  if (!symbolMapExists(paths.symbolsPath)) {
    buildSymbolMap(paths.treeDir, meta.data.files, paths.symbolsPath);
  }

  const mapped = findSymbolsByName(loadSymbolMap(paths.symbolsPath), name, 8);
  if (mapped.length) {
    return {
      ok: true,
      data: {
        symbol: name,
        hits: mapped.map((s) => ({
          path: s.path,
          line: s.line,
          text: s.text,
          kind: s.kind,
        })),
      },
    };
  }

  // Fallback: FTS phrase search for common definition forms
  if (!ftsIndexExists(paths.ftsPath)) {
    buildFtsIndex(paths.treeDir, meta.data.files, paths.ftsPath);
  }
  const patterns = [
    `function ${name}`,
    `class ${name}`,
    `const ${name}`,
    `type ${name}`,
    `def ${name}`,
  ];
  const hits: Array<{ path: string; line: number; text: string }> = [];
  for (const p of patterns) {
    hits.push(...searchFts(paths.ftsPath, p, 4));
    if (hits.length >= 8) break;
  }
  return { ok: true, data: { symbol: name, hits: hits.slice(0, 8) } };
}
