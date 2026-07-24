#!/usr/bin/env node
/**
 * Package the extension for both stores.
 *
 * The source manifest is the Firefox one; the Chrome build drops
 * `browser_specific_settings`, which Chrome flags as an unrecognized key.
 *
 *     npm run build   ->   dist/dash-randomizer-{chrome,firefox}.zip
 */
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root, "dist");
const stage = join(dist, "stage");

const SHARED_FILES = ["manifest.json", "content.js", "popup.html", "popup.css", "popup.js"];
const SHARED_DIRS = ["icons"];

const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));

function build(target) {
  const out = join(stage, target);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  for (const file of SHARED_FILES) cpSync(join(root, file), join(out, file));
  for (const dir of SHARED_DIRS) cpSync(join(root, dir), join(out, dir), { recursive: true });

  const targetManifest = structuredClone(manifest);
  if (target === "chrome") delete targetManifest.browser_specific_settings;
  writeFileSync(join(out, "manifest.json"), JSON.stringify(targetManifest, null, 2) + "\n");

  const zip = join(dist, `dash-randomizer-${target}.zip`);
  rmSync(zip, { force: true });
  execFileSync("zip", ["-r", "-q", zip, "."], { cwd: out });
  console.log(`built ${zip.slice(root.length + 1)}`);
}

mkdirSync(dist, { recursive: true });
build("chrome");
build("firefox");
rmSync(stage, { recursive: true, force: true });
