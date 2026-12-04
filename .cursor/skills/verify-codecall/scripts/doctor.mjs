#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { baseUrl, defaultPort, pathsFor, runId, writeJson } from "./lib.mjs";

const id = runId();
const paths = pathsFor(id);
const port = defaultPort();
const url = baseUrl(port);

let meta = null;
try {
  meta = JSON.parse(await readFile(paths.metaFile, "utf8"));
} catch {
  /* optional */
}

const report = {
  ok: false,
  runId: id,
  expectedPort: port,
  baseUrl: url,
  meta,
  checks: {},
};

try {
  const res = await fetch(`${url}/health`);
  report.checks.httpStatus = res.status;
  const body = await res.json();
  report.checks.health = body;
  report.ok = res.ok && body?.ok === true && body?.service === "codecall-server";
  if (meta?.port && meta.port !== port) {
    report.ok = false;
    report.checks.portMismatch = { meta: meta.port, env: port };
  }
} catch (err) {
  report.checks.error = err instanceof Error ? err.message : String(err);
}

await writeJson(`${paths.artifacts}/doctor.json`, report);
console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
