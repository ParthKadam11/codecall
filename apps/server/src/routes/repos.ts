import { IndexRepoRequestSchema } from "@codecall/shared";
import type { FastifyInstance } from "fastify";
import { parseGitHubUrl } from "../repo/parse.js";

//Index endpoint stub — validates URL and returns a repoId. Tarball download + FTS land in the next slice.

export async function repoRoutes(app: FastifyInstance): Promise<void> {
  app.post("/api/repos", async (req, reply) => {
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
    const repoId = `${owner}/${repo}`.toLowerCase();

    // Placeholder: real indexing will set status to indexing → ready
    return {
      repoId,
      owner,
      repo,
      canonicalUrl,
      status: "ready" as const,
      message:
        "URL accepted. Tarball ingest + FTS index come next — voice/text can still be scaffolded against this id.",
    };
  });
}
