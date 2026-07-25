/**
 * Real-browser end-to-end check: loads the built Chrome extension into
 * Chromium and drives it through the popup.
 *
 *     node test/e2e/chromium.e2e.mjs
 *
 * Set CHROMIUM_PATH to use a Chromium already on disk instead of the one
 * Playwright manages.
 *
 * This is deliberately not part of `npm test` — it needs a browser download,
 * so it runs as its own CI job.
 */
import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stage } from "../../scripts/build.mjs";

const checks = [];
function check(name, condition, detail = "") {
  checks.push({ name, ok: Boolean(condition), detail });
}

// Test what we actually ship, not the working tree.
const extension = stage("chrome");

const userDataDir = mkdtempSync(join(tmpdir(), "dash-randomizer-"));
const pagePath = join(userDataDir, "page.html");
const original = "-".repeat(40);
writeFileSync(
  pagePath,
  `<!DOCTYPE html><html><body>
     <p id="p">${original}</p>
     <pre><code id="c">git commit --amend</code></pre>
     <div id="host"></div>
   </body></html>`,
);

// Unpacked extensions get an id derived from the absolute path they load from.
const hex = createHash("sha256").update(extension).digest("hex").slice(0, 32);
const extensionId = [...hex].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join("");

const launchOptions = {
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
};
if (process.env.CHROMIUM_PATH) {
  launchOptions.executablePath = process.env.CHROMIUM_PATH;
} else {
  // The "chromium" channel is the new headless mode, which supports extensions.
  launchOptions.channel = "chromium";
}

const context = await chromium.launchPersistentContext(userDataDir, launchOptions);

const errors = [];
const page = await context.newPage();
page.on("pageerror", (e) => errors.push(`page: ${e}`));
page.on("console", (m) => m.type() === "error" && errors.push(`page console: ${m.text()}`));

await page.goto(`file://${pagePath}`);
await page.waitForTimeout(1500);

const randomized = await page.textContent("#p");
check("dashes are randomized", randomized !== original, randomized);
check("text length is preserved", randomized.length === original.length);
check(
  "only the three dashes are used",
  [...randomized].every((c) => ["-", "–", "—"].includes(c)),
);
check(
  "code blocks are skipped by default",
  (await page.textContent("#c")) === "git commit --amend",
);

// Content injected after load should be picked up by the MutationObserver.
await page.evaluate(() => {
  const el = document.createElement("p");
  el.id = "late";
  el.textContent = "added-later-node";
  document.getElementById("host").appendChild(el);
});
await page.waitForTimeout(500);
check(
  "dynamically added nodes are processed",
  /^added[-–—]later[-–—]node$/.test(await page.textContent("#late")),
);

const popup = await context.newPage();
popup.on("pageerror", (e) => errors.push(`popup: ${e}`));
await popup.goto(`chrome-extension://${extensionId}/popup.html`);
await popup.waitForTimeout(300);

check("popup defaults to enabled", await popup.isChecked("#enabled"));
check("popup defaults to skipping code", await popup.isChecked("#skipCode"));

await popup.click("#reroll");
await page.waitForTimeout(400);
check("re-roll changes the dashes", (await page.textContent("#p")) !== randomized);

await popup.uncheck("#skipCode");
await page.waitForTimeout(400);
check(
  "unchecking skipCode rewrites code blocks",
  (await page.textContent("#c")) !== "git commit --amend",
);

await popup.uncheck("#enabled");
await page.waitForTimeout(400);
check("disabling restores the original text", (await page.textContent("#p")) === original);
check(
  "disabling restores code blocks",
  (await page.textContent("#c")) === "git commit --amend",
);
check("re-roll is disabled when off", await popup.isDisabled("#reroll"));

await popup.check("#enabled");
await page.waitForTimeout(400);
check("re-enabling randomizes again", (await page.textContent("#p")) !== original);

check("no console or page errors", errors.length === 0, errors.join("; "));

await context.close();

let failed = 0;
for (const { name, ok, detail } of checks) {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${!ok && detail ? ` -- ${detail}` : ""}`);
  if (!ok) failed++;
}
console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
process.exit(failed ? 1 : 0);
