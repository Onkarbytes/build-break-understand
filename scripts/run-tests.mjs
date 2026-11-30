#!/usr/bin/env node
// Bundles test/*.test.ts with the app's "@/..." paths (esbuild, already used by the Cloudflare build), then runs node --test.
import { build } from "esbuild";
import { readdirSync, mkdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const out = path.join(process.cwd(), ".test-build");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const entries = readdirSync("test").filter((f) => f.endsWith(".test.ts")).map((f) => path.join("test", f));
await build({
  entryPoints: entries, outdir: out, bundle: true, platform: "node", format: "esm", target: "node20",
  outExtension: { ".js": ".mjs" }, packages: "external",
  alias: { "@": "./src", "server-only": "./test/server-only-stub.ts" }, logLevel: "warning",
});
const r = spawnSync(process.execPath, ["--test", ...entries.map((e) => path.join(out, path.basename(e).replace(/\.ts$/, ".mjs")))], { stdio: "inherit", env: { ...process.env, NODE_ENV: "test" } });
rmSync(out, { recursive: true, force: true });
process.exit(r.status ?? 1);
