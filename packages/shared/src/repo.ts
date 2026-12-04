import { z } from "zod";

const GITHUB_REPO_RE =
  /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i;

export const GitHubRepoUrlSchema = z
  .string()
  .url()
  .transform((url, ctx) => {
    const match = GITHUB_REPO_RE.exec(url.trim());
    if (!match) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Expected a public github.com/owner/repo URL",
      });
      return z.NEVER;
    }
    const owner = match[1]!;
    const repo = match[2]!;
    return {
      owner,
      repo,
      canonicalUrl: `https://github.com/${owner}/${repo}`,
    };
  });

export type ParsedGitHubRepo = z.infer<typeof GitHubRepoUrlSchema>;

export const IndexRepoRequestSchema = z.object({
  url: z.string().min(1),
});

export const IndexRepoResponseSchema = z.object({
  repoId: z.string(),
  owner: z.string(),
  repo: z.string(),
  sha: z.string().optional(),
  status: z.enum(["ready", "indexing", "error"]),
  message: z.string().optional(),
});
export type IndexRepoResponse = z.infer<typeof IndexRepoResponseSchema>;
