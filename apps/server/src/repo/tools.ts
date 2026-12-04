import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getLatestMeta, repoPaths, type RepoMeta } from "./cache.js";
import { REPO_LIMITS } from "./limits.js";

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

  const rel = path.replace(/\\/g, "/").replace(/^\/+/, "");
  const known = meta.data.files.some((f) => f.path === rel);
  if (!known) {
    return { ok: false, message: `File not found in index: ${rel}` };
  }

  const abs = join(treeRoot(meta.data), rel);
  let text: string;
  try {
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

  const hits: Array<{ path: string; line: number; text: string }> = [];
  const root = treeRoot(meta.data);

  for (const file of meta.data.files) {
    if (hits.length >= REPO_LIMITS.maxSearchHits) break;
    let text: string;
    try {
      text = await readFile(join(root, file.path), "utf8");
    } catch {
      continue;
    }
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (hits.length >= REPO_LIMITS.maxSearchHits) break;
      const line = lines[i] ?? "";
      if (line.toLowerCase().includes(q.toLowerCase())) {
        hits.push({
          path: file.path,
          line: i + 1,
          text: line.slice(0, 240),
        });
      }
    }
  }

  return { ok: true, data: { hits } };
}
