#!/usr/bin/env node
import { baseUrl, defaultPort, ensureDirs, runId, writeJson } from "./lib.mjs";

const id = runId();
const paths = await ensureDirs(id);
const api = baseUrl(defaultPort());
const repoId = process.env.CODECALL_VERIFY_REPO_ID ?? "sindresorhus/is";
const query = process.env.CODECALL_VERIFY_SEARCH ?? "export";

async function get(path) {
  const res = await fetch(`${api}${path}`);
  const body = await res.json();
  return { status: res.status, body };
}

const list = await get(
  `/api/tools/list_files?repoId=${encodeURIComponent(repoId)}`,
);
const search = await get(
  `/api/tools/search?repoId=${encodeURIComponent(repoId)}&query=${encodeURIComponent(query)}`,
);

let read = null;
const firstPath = list.body?.paths?.[0];
if (firstPath) {
  read = await get(
    `/api/tools/read_file?repoId=${encodeURIComponent(repoId)}&path=${encodeURIComponent(firstPath)}&startLine=1&endLine=20`,
  );
}

const proof = {
  feature: "code-tools",
  repoId,
  list,
  search,
  read,
  ok:
    list.status === 200 &&
    Array.isArray(list.body?.paths) &&
    list.body.paths.length > 0 &&
    search.status === 200 &&
    Array.isArray(search.body?.hits) &&
    read?.status === 200 &&
    typeof read.body?.content === "string",
};

await writeJson(`${paths.artifacts}/code-tools.json`, proof);
console.log(JSON.stringify(proof, null, 2));
process.exit(proof.ok ? 0 : 1);
