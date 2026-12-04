import { env } from "../config.js";
import { REPO_LIMITS } from "./limits.js";

export class RepoIngestError extends Error {
  constructor(
    message: string,
    readonly code:
      | "not_found"
      | "private_or_forbidden"
      | "too_large"
      | "rate_limited"
      | "github_error",
  ) {
    super(message);
    this.name = "RepoIngestError";
  }
}

function ghHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    accept: "application/vnd.github+json",
    "user-agent": "codecall",
    "x-github-api-version": "2022-11-28",
  };
  if (env.githubToken) {
    headers.authorization = `Bearer ${env.githubToken}`;
  }
  return headers;
}

export async function resolveDefaultSha(
  owner: string,
  repo: string,
): Promise<{ sha: string; defaultBranch: string }> {
  const res = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
    headers: ghHeaders(),
  });

  if (res.status === 404) {
    throw new RepoIngestError(
      "Repository not found. Only public GitHub repos are supported.",
      "not_found",
    );
  }
  if (res.status === 401 || res.status === 403) {
    const body = await res.text();
    if (res.status === 403 && body.toLowerCase().includes("rate limit")) {
      throw new RepoIngestError(
        "GitHub rate limit hit. Set GITHUB_TOKEN on the server.",
        "rate_limited",
      );
    }
    throw new RepoIngestError(
      "GitHub refused access. The repo may be private.",
      "private_or_forbidden",
    );
  }
  if (!res.ok) {
    throw new RepoIngestError(
      `GitHub error ${res.status}`,
      "github_error",
    );
  }

  const json = (await res.json()) as {
    private?: boolean;
    default_branch?: string;
  };
  if (json.private) {
    throw new RepoIngestError(
      "Private repositories are not supported.",
      "private_or_forbidden",
    );
  }
  const defaultBranch = json.default_branch ?? "main";

  const commitRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/commits/${encodeURIComponent(defaultBranch)}`,
    { headers: ghHeaders() },
  );
  if (!commitRes.ok) {
    throw new RepoIngestError(
      `Could not resolve commit for branch ${defaultBranch}`,
      "github_error",
    );
  }
  const commit = (await commitRes.json()) as { sha?: string };
  if (!commit.sha) {
    throw new RepoIngestError("Missing commit SHA from GitHub", "github_error");
  }
  return { sha: commit.sha, defaultBranch };
}

export async function downloadTarball(
  owner: string,
  repo: string,
  sha: string,
): Promise<Buffer> {
  const url = `https://codeload.github.com/${owner}/${repo}/tar.gz/${sha}`;
  const res = await fetch(url, {
    headers: {
      "user-agent": "codecall",
      ...(env.githubToken
        ? { authorization: `Bearer ${env.githubToken}` }
        : {}),
    },
  });

  if (res.status === 404) {
    throw new RepoIngestError("Tarball not found for that commit.", "not_found");
  }
  if (!res.ok) {
    throw new RepoIngestError(
      `Tarball download failed (${res.status})`,
      "github_error",
    );
  }

  const len = Number(res.headers.get("content-length") ?? "0");
  if (len > REPO_LIMITS.maxTarballBytes) {
    throw new RepoIngestError(
      "Repository archive is too large to ingest.",
      "too_large",
    );
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new RepoIngestError("Empty tarball response", "github_error");
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > REPO_LIMITS.maxTarballBytes) {
      reader.cancel().catch(() => undefined);
      throw new RepoIngestError(
        "Repository archive is too large to ingest.",
        "too_large",
      );
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}
