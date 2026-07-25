#!/usr/bin/env node
/**
 * Guard that a release tag matches the version in manifest.json.
 *
 *     node scripts/check-version.mjs v1.2.3
 *
 * Release builds are named from the manifest, so a tag that disagrees with it
 * produces artifacts labelled with the wrong version. Fail loudly instead.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

const tag = process.argv[2];
if (!tag) {
  console.error("usage: node scripts/check-version.mjs <tag>");
  process.exit(2);
}

const manifestVersion = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8")).version;
const packageVersion = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const tagVersion = tag.replace(/^v/, "");

const problems = [];
if (tagVersion !== manifestVersion) {
  problems.push(`tag ${tag} != manifest.json version ${manifestVersion}`);
}
if (tagVersion !== packageVersion) {
  problems.push(`tag ${tag} != package.json version ${packageVersion}`);
}

// Chrome requires 1-4 dot-separated integers, each 0-65535, no leading zeroes.
if (!/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){0,3}$/.test(manifestVersion)) {
  problems.push(`manifest version ${manifestVersion} is not a valid extension version`);
}
if (manifestVersion.split(".").some((part) => Number(part) > 65535)) {
  problems.push(`manifest version ${manifestVersion} has a part above 65535`);
}

if (problems.length) {
  for (const problem of problems) console.error(`error: ${problem}`);
  process.exit(1);
}

console.log(`version ${manifestVersion} matches tag ${tag}`);
