# Dash Randomizer

A browser extension that takes every dash in a page's text and swaps it for a
random pick from the hyphen (`-`), the en dash (`–`), and the em dash (`—`).

One codebase, Manifest V3, runs on both Chrome and Firefox.

## What it does

- Rewrites the text of every page you visit, including frames.
- Catches content that shows up later — infinite scroll, single-page app
  navigation, anything a script injects.
- Normalizes the wider dash family on the way in (`‐ ‑ ‒ – — ― −`), so the
  output is always one of the three above.
- Leaves alone: `<script>`, `<style>`, `<noscript>`, `<textarea>`, `<title>`,
  `<template>`, anything `contenteditable`, and any subtree marked with
  `data-dash-randomizer-skip`.
- Leaves `<code>`, `<pre>`, `<kbd>`, `<samp>`, and `<var>` alone too, unless you
  turn that option off in the popup.

Only text nodes are touched, so URLs in `href` attributes, form values, and
anything else the page sends back to a server are untouched. Turning the
extension off restores the original text in every open tab.

### Popup

| Control | Effect |
| --- | --- |
| Randomize dashes | Master on/off. Off restores the original text everywhere. |
| Leave code and preformatted text alone | On by default, so command lines and code samples stay copy-pasteable. |
| Re-roll every dash | Draws a fresh random dash for every dash on every open page. |

Settings live in `storage.local` and content scripts react to storage changes,
which is why the extension needs no `tabs` or host permissions beyond the
content script match itself.

## Install for development

**Chrome** — go to `chrome://extensions`, turn on Developer mode, click
"Load unpacked", and select this directory.

**Firefox** — go to `about:debugging#/runtime/this-firefox`, click
"Load Temporary Add-on", and select `manifest.json`. Temporary add-ons are
removed when Firefox restarts.

## Build

```sh
npm run build
```

Writes two store-ready zips to `dist/`:

- `dash-randomizer-chrome.zip` — `browser_specific_settings` stripped, since
  Chrome flags it as an unrecognized key.
- `dash-randomizer-firefox.zip` — the manifest as-is.

## Test

```sh
npm install   # jsdom, the only dev dependency
npm test
```

The suite runs `content.js` inside a jsdom page against a fake extension
storage API, covering the replacement itself, the skip rules, dynamically added
content, the guard against re-randomizing its own output, and the
restore-on-disable path.

## Icons

`icons/*.png` are generated, not hand-drawn. To regenerate them:

```sh
python3 scripts/generate_icons.py
```

## Notes on the implementation

The one genuinely tricky part is that the extension rewrites text while a
`MutationObserver` watches for text changes. Writing a dash triggers the
observer, which would re-roll the dash, which triggers the observer again.
`content.js` keeps a `WeakMap` of the exact string it last wrote to each text
node and skips any node whose current text matches — its own writes are
recognized and ignored, while genuine page updates still get processed. A
second `WeakMap` holds each node's original text, which is what makes both
"re-roll" and "restore on disable" work from the pristine text rather than
compounding on previous rewrites.
