import test from "node:test";
import assert from "node:assert/strict";
import { loadPage, DASHES, skeleton } from "./harness.mjs";

test("replaces dashes with hyphen, en dash, or em dash", async () => {
  const { document } = await loadPage("<p>well-known - a b—c – d</p>");
  const text = document.querySelector("p").textContent;

  assert.equal(skeleton(text), skeleton("well-known - a b—c – d"));
  for (const char of text) {
    if (/[a-z ]/.test(char)) continue;
    assert.ok(DASHES.includes(char), `unexpected character ${JSON.stringify(char)}`);
  }
});

test("normalizes exotic dashes into the three-dash set", async () => {
  const { document } = await loadPage("<p>a‐b‑c‒d―e−f</p>");
  const text = document.querySelector("p").textContent;

  assert.equal(text.length, 11);
  for (const char of [...text].filter((c) => !/[a-f]/.test(c))) {
    assert.ok(DASHES.includes(char));
  }
});

test("produces a mix of dashes over a long run", async () => {
  const { document } = await loadPage(`<p>${"-".repeat(600)}</p>`);
  const used = new Set(document.querySelector("p").textContent);

  assert.deepEqual([...used].sort(), [...DASHES].sort());
});

test("leaves text with no dashes untouched", async () => {
  const { document } = await loadPage("<p>nothing to see here</p>");
  assert.equal(document.querySelector("p").textContent, "nothing to see here");
});

test("skips script, style, textarea, and title", async () => {
  const { document } = await loadPage(`
    <script>const a = 1 - 2;</script>
    <style>.a-b { margin: -1px; }</style>
    <textarea>type-here</textarea>
    <p>real-text</p>
  `);

  assert.equal(document.querySelector("script").textContent, "const a = 1 - 2;");
  assert.equal(document.querySelector("style").textContent, ".a-b { margin: -1px; }");
  assert.equal(document.querySelector("textarea").textContent, "type-here");
  assert.match(document.querySelector("p").textContent, /^real[-–—]text$/);
});

test("skips code blocks when skipCode is on", async () => {
  const { document } = await loadPage("<pre><code>git commit --amend</code></pre><p>a-b</p>");

  assert.equal(document.querySelector("code").textContent, "git commit --amend");
  assert.match(document.querySelector("p").textContent, /^a[-–—]b$/);
});

test("rewrites code blocks when skipCode is off", async () => {
  const { document } = await loadPage("<pre><code>git commit --amend</code></pre>", {
    settings: { skipCode: false },
  });

  const text = document.querySelector("code").textContent;
  assert.equal(skeleton(text), skeleton("git commit --amend"));
  assert.notEqual(text, "git commit --amend");
});

test("skips contenteditable regions", async () => {
  const { document } = await loadPage('<div contenteditable="true"><p>draft-text</p></div>');
  assert.equal(document.querySelector("p").textContent, "draft-text");
});

test("skips subtrees marked with data-dash-randomizer-skip", async () => {
  const { document } = await loadPage("<div data-dash-randomizer-skip><p>leave-me</p></div>");
  assert.equal(document.querySelector("p").textContent, "leave-me");
});

test("processes nodes added after load", async () => {
  const { document, flush } = await loadPage("<div id='host'></div>");

  const p = document.createElement("p");
  p.textContent = "late-arrival";
  document.getElementById("host").appendChild(p);
  await flush();

  assert.match(p.textContent, /^late[-–—]arrival$/);
});

test("does not re-randomize its own writes", async () => {
  const { document, flush } = await loadPage(`<p>${"-".repeat(40)}</p>`);
  const p = document.querySelector("p");
  const first = p.textContent;

  await flush();
  await flush();

  assert.equal(p.textContent, first);
});

test("disabling restores the original text", async () => {
  const { document, storage, flush } = await loadPage("<p>well-known—phrase</p>");
  const p = document.querySelector("p");
  assert.notEqual(p.textContent, "well-known—phrase");

  await storage.local.set({ enabled: false });
  await flush();

  assert.equal(p.textContent, "well-known—phrase");
});

test("re-enabling randomizes again", async () => {
  const { document, storage, flush } = await loadPage(`<p>${"-".repeat(40)}</p>`);
  const p = document.querySelector("p");

  await storage.local.set({ enabled: false });
  await flush();
  assert.equal(p.textContent, "-".repeat(40));

  await storage.local.set({ enabled: true });
  await flush();
  assert.notEqual(p.textContent, "-".repeat(40));
});

test("starting disabled leaves the page alone", async () => {
  const { document } = await loadPage("<p>a-b—c</p>", { settings: { enabled: false } });
  assert.equal(document.querySelector("p").textContent, "a-b—c");
});

test("reroll nonce re-rolls from the original text", async () => {
  const { document, storage, flush } = await loadPage(`<p>${"-".repeat(60)}</p>`);
  const p = document.querySelector("p");
  const first = p.textContent;

  await storage.local.set({ rerollNonce: 1 });
  await flush();

  assert.notEqual(p.textContent, first);
  assert.equal(p.textContent.length, 60);
  for (const char of p.textContent) assert.ok(DASHES.includes(char));
});

test("turning skipCode off later picks up code blocks", async () => {
  const { document, storage, flush } = await loadPage("<code>a-b-c-d-e</code><p>x-y</p>");
  assert.equal(document.querySelector("code").textContent, "a-b-c-d-e");

  await storage.local.set({ skipCode: false });
  await flush();

  const code = document.querySelector("code").textContent;
  assert.equal(skeleton(code), skeleton("a-b-c-d-e"));
  assert.notEqual(code, "a-b-c-d-e");
});

test("turning skipCode back on restores code blocks", async () => {
  const { document, storage, flush } = await loadPage("<code>a-b-c-d-e</code>", {
    settings: { skipCode: false },
  });
  assert.notEqual(document.querySelector("code").textContent, "a-b-c-d-e");

  await storage.local.set({ skipCode: true });
  await flush();

  assert.equal(document.querySelector("code").textContent, "a-b-c-d-e");
});
