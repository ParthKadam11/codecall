import { IndexRepoRequestSchema } from "@codecall/shared";
import type { FastifyInstance } from "fastify";
import { clientIp } from "../clientIp.js";
import { indexRateLimit } from "../rateLimit.js";
import { getLatestMeta } from "../repo/cache.js";
import { indexPublicRepo } from "../repo/indexer.js";
import { parseGitHubUrl } from "../repo/parse.js";
import { listFiles, readRepoFile, searchRepo } from "../repo/tools.js";

function httpStatusForCode(code: string): number {
  switch (code) {
    case "not_found":
      return 404;
    case "private_or_forbidden":
      return 403;
    case "too_large":
      return 413;
    case "rate_limited":
      return 429;
    default:
      return 400;
  }
}

export async function repoRoutes(app: FastifyInstance): Promise<void> {
  app.post("/api/repos", async (req, reply) => {
    const gate = indexRateLimit(clientIp(req));
    if (!gate.ok) {
      return reply
        .code(429)
        .header("retry-after", String(gate.retryAfterSec))
        .send({
          error: "rate_limited",
          message: `Too many index requests. Retry in ${gate.retryAfterSec}s.`,
        });
    }

    const body = IndexRepoRequestSchema.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({
        error: "invalid_body",
        message: body.error.flatten(),
      });
    }

    const parsed = parseGitHubUrl(body.data.url);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "invalid_repo",
        message:
          parsed.error.issues[0]?.message ??
          "Expected a public github.com/owner/repo URL",
      });
    }

    const { owner, repo, canonicalUrl } = parsed.data;
    const result = await indexPublicRepo({ owner, repo, canonicalUrl });

    if (!result.ok) {
      return reply.code(httpStatusForCode(result.code)).send({
        error: result.code,
        message: result.message,
      });
    }

    const { meta, cacheHit } = result;
    return {
      repoId: meta.repoId,
      owner: meta.owner,
      repo: meta.repo,
      sha: meta.sha,
      canonicalUrl: meta.canonicalUrl,
      status: "ready" as const,
      cacheHit,
      fileCount: meta.fileCount,
      skipped: meta.skipped,
      message: cacheHit
        ? `Cache hit for ${meta.sha.slice(0, 7)} (${meta.fileCount} files)`
        : meta.message,
    };
  });

  app.get("/api/repos/status", async (req, reply) => {
    const repoId = String((req.query as { repoId?: string }).repoId ?? "")
      .trim()
      .toLowerCase();
    if (!repoId) {
      return reply.code(400).send({ error: "missing_repoId" });
    }
    const meta = getLatestMeta(repoId);
    if (!meta) {
      return reply.code(404).send({
        error: "not_indexed",
        message: "Repo not in memory cache. POST /api/repos first.",
      });
    }
    return {
      repoId: meta.repoId,
      sha: meta.sha,
      status: meta.status,
      fileCount: meta.fileCount,
      skipped: meta.skipped,
      indexedAt: meta.indexedAt,
      message: meta.message,
    };
  });

  // Fastify doesn't love slashes in params — use query repoId for tools
  app.get("/api/tools/list_files", async (req, reply) => {
    const q = req.query as { repoId?: string; path?: string };
    if (!q.repoId) {
      return reply.code(400).send({ error: "missing_repoId" });
    }
    const result = listFiles(q.repoId, q.path ?? "");
    if (!result.ok) {
      return reply.code(404).send({ error: "tool_error", message: result.message });
    }
    return result.data;
  });

  app.get("/api/tools/read_file", async (req, reply) => {
    const q = req.query as {
      repoId?: string;
      path?: string;
      startLine?: string;
      endLine?: string;
    };
    if (!q.repoId || !q.path) {
      return reply
        .code(400)
        .send({ error: "missing_params", message: "repoId and path required" });
    }
    const result = await readRepoFile(
      q.repoId,
      q.path,
      q.startLine ? Number(q.startLine) : 1,
      q.endLine ? Number(q.endLine) : undefined,
    );
    if (!result.ok) {
      return reply.code(404).send({ error: "tool_error", message: result.message });
    }
    return result.data;
  });

  app.get("/api/tools/search", async (req, reply) => {
    const q = req.query as { repoId?: string; query?: string };
    if (!q.repoId || !q.query) {
      return reply
        .code(400)
        .send({ error: "missing_params", message: "repoId and query required" });
    }
    const result = await searchRepo(q.repoId, q.query);
    if (!result.ok) {
      return reply.code(404).send({ error: "tool_error", message: result.message });
    }
    return result.data;
  });
}
