"use strict";

const api = globalThis.browser ?? globalThis.chrome;

const DEFAULTS = { enabled: true, skipCode: true };

const enabled = document.getElementById("enabled");
const skipCode = document.getElementById("skipCode");
const reroll = document.getElementById("reroll");

function syncControls() {
  skipCode.disabled = !enabled.checked;
  reroll.disabled = !enabled.checked;
}

api.storage.local.get(DEFAULTS).then((stored) => {
  enabled.checked = stored.enabled;
  skipCode.checked = stored.skipCode;
  syncControls();
});

enabled.addEventListener("change", () => {
  syncControls();
  api.storage.local.set({ enabled: enabled.checked });
});

skipCode.addEventListener("change", () => {
  api.storage.local.set({ skipCode: skipCode.checked });
});

// Content scripts listen for storage changes, so bumping a nonce is enough to
// tell every open tab to re-roll. No tabs or host permissions needed.
reroll.addEventListener("click", () => {
  api.storage.local.set({ rerollNonce: Date.now() });
});
