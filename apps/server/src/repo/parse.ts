import { GitHubRepoUrlSchema } from "@codecall/shared";

export function parseGitHubUrl(url: string) {
  return GitHubRepoUrlSchema.safeParse(url);
}
