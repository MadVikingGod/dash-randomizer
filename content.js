/**
 * Dash Randomizer - content script
 *
 * Walks the visible text of a page and swaps every dash-like character for a
 * random pick from: hyphen-minus (-), en dash (–), em dash (—).
 *
 * The extension talks to its popup purely through extension storage, so it
 * needs no host permissions beyond the content script match itself.
 */
(() => {
  "use strict";

  const api = globalThis.browser ?? globalThis.chrome;

  /** Characters we consider "a dash" on the way in. */
  const DASH_RE = /[-‐‑‒–—―−]/g;
  const HAS_DASH_RE = /[-‐‑‒–—―−]/;

  /** What we may turn them into. */
  const DASHES = ["-", "–", "—"];

  /** Elements whose text we never touch. */
  const SKIP_TAGS = new Set([
    "SCRIPT",
    "STYLE",
    "NOSCRIPT",
    "TEXTAREA",
    "TITLE",
    "TEMPLATE",
  ]);

  /** Additionally skipped when the "leave code alone" option is on. */
  const CODE_TAGS = new Set(["CODE", "PRE", "KBD", "SAMP", "VAR", "TT"]);

  const DEFAULTS = { enabled: true, skipCode: true };

  let settings = { ...DEFAULTS };

  /** Text nodes we have rewritten, so we can put them back. */
  const touched = new Set();
  /** node -> text as it was before we ever touched it. */
  const originals = new WeakMap();
  /** node -> exact text we last wrote, so our own writes don't re-trigger us. */
  const lastWritten = new WeakMap();

  let observer = null;

  function randomDash() {
    return DASHES[Math.floor(Math.random() * DASHES.length)];
  }

  function randomize(text) {
    return text.replace(DASH_RE, randomDash);
  }

  function isSkipped(node) {
    for (let el = node.parentElement; el; el = el.parentElement) {
      const tag = el.tagName.toUpperCase();
      if (SKIP_TAGS.has(tag)) return true;
      if (settings.skipCode && CODE_TAGS.has(tag)) return true;
      if (el.isContentEditable) return true;
      if (el.dataset && el.dataset.dashRandomizerSkip !== undefined) return true;
    }
    return false;
  }

  function processTextNode(node) {
    const current = node.data;
    if (!current || !HAS_DASH_RE.test(current)) return;
    if (lastWritten.get(node) === current) return; // our own handiwork
    if (isSkipped(node)) return;

    if (!originals.has(node)) originals.set(node, current);
    const next = randomize(originals.get(node));
    touched.add(node);
    lastWritten.set(node, next);
    if (next !== current) node.data = next;
  }

  function walk(root) {
    if (root.nodeType === Node.TEXT_NODE) {
      processTextNode(root);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE
        && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) {
      return;
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) processTextNode(node);
  }

  /** Re-roll every dash on the page from its original text. */
  function rerandomize() {
    for (const node of touched) {
      const original = originals.get(node);
      if (original === undefined || !node.isConnected) continue;
      const next = randomize(original);
      lastWritten.set(node, next);
      node.data = next;
    }
  }

  function restore() {
    for (const node of touched) {
      const original = originals.get(node);
      // Forget what we wrote, so a later re-enable treats the node as fresh
      // rather than mistaking the restored text for its own output.
      lastWritten.delete(node);
      if (original === undefined || !node.isConnected) continue;
      node.data = original;
    }
    touched.clear();
  }

  function startObserving() {
    if (observer) return;
    observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData") {
          processTextNode(record.target);
        } else {
          for (const added of record.addedNodes) walk(added);
        }
      }
    });
    observer.observe(document.documentElement || document, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  }

  function stopObserving() {
    if (!observer) return;
    observer.disconnect();
    observer = null;
  }

  function enable() {
    walk(document.body || document.documentElement);
    startObserving();
  }

  function disable() {
    stopObserving();
    restore();
  }

  function applySettings(next, { previous } = {}) {
    settings = { ...DEFAULTS, ...next };
    if (!settings.enabled) {
      disable();
      return;
    }
    // Turning "leave code alone" off mid-flight means there is new text to
    // catch, so a fresh walk is needed either way.
    if (previous && previous.enabled && previous.skipCode !== settings.skipCode) {
      restore();
    }
    enable();
  }

  api.storage.local.get(DEFAULTS).then((stored) => {
    applySettings(stored);
  });

  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    const previous = settings;
    const next = { ...settings };
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (key in DEFAULTS) next[key] = newValue;
    }
    if ("rerollNonce" in changes) {
      if (settings.enabled) rerandomize();
      // A reroll on its own carries no settings change.
      if (Object.keys(changes).length === 1) return;
    }
    applySettings(next, { previous });
  });
})();
