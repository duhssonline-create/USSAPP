#!/usr/bin/env node
/**
 * Nitro inlines @electric-sql/pglite and then loads
 * pglite.data / pglite.wasm / initdb.wasm via `new URL("./…", import.meta.url)`.
 * Those files are not emitted next to the bundle, so the PGLite preview
 * (no DATABASE_URL) crashes with ENOENT. Copy them beside the bundled module.
 * Neon deploys never import this module; the extra files are only a fallback.
 */
import { copyFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const libs = join(root, ".vercel/output/functions/__server.func/_libs");
const bundle = join(libs, "electric-sql__pglite.mjs");
const srcDir = join(root, "node_modules/@electric-sql/pglite/dist");
const files = ["pglite.data", "pglite.wasm", "initdb.wasm"];

if (!existsSync(bundle)) {
  console.log("[pglite] bundled module not present — skipping asset copy");
  process.exit(0);
}

for (const name of files) {
  const from = join(srcDir, name);
  if (!existsSync(from)) {
    console.error(`[pglite] missing ${from}`);
    process.exit(1);
  }
  copyFileSync(from, join(libs, name));
  console.log(`[pglite] copied ${name}`);
}
