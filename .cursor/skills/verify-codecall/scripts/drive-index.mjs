#!/usr/bin/env node
/**
 * Drive: load a public GitHub repo via POST /api/repos
 * Default fixture: sindresorhus/is (small, public).
 */
import { baseUrl, defaultPort, ensureDirs, runId, writeJson } from "./lib.mjs";

const id = runId();
const paths = await ensureDirs(id);
const url =
  process.env.CODECALL_VERIFY_REPO_URL ?? "https://github.com/sindresorhus/is";
const api = baseUrl(defaultPort());

const started = Date.now();
const res = await fetch(`${api}/api/repos`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ url }),
});
const body = await res.json();
const elapsedMs = Date.now() - started;

const proof = {
  feature: "load-repo",
  action: { method: "POST", path: "/api/repos", url },
  httpStatus: res.status,
  elapsedMs,
  body,
  ok:
    res.ok &&
    body?.status === "ready" &&
    typeof body?.repoId === "string" &&
    typeof body?.fileCount === "number" &&
    body.fileCount > 0,
};

await writeJson(`${paths.artifacts}/load-repo.json`, proof);
console.log(JSON.stringify(proof, null, 2));
process.exit(proof.ok ? 0 : 1);
