import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.endsWith("/client/preferences.ts") && specifier === "./mascot-position") {
      return nextResolve("./mascot-position.ts", context);
    }
    return nextResolve(specifier, context);
  },
});
const { readPlaygroundPreferences } = await import("../client/preferences.ts");
hooks.deregister();

const first = { x: 0.15, y: 0.3 };
const second = { x: 0.75, y: 0.4 };
const legacyKey = (agent) => `paseo-playground:positions:host:${agent}`;
const sharedKey = "paseo-playground:preferences";

function storage(entries) {
  const saved = new Map(entries.map(([key, value]) => [key, JSON.stringify(value)]));
  const keys = [...saved.keys()];
  return {
    length: keys.length,
    key: (index) => keys[index] ?? null,
    getItem: (key) => saved.get(key) ?? null,
    setItem: () => assert.fail("Reading preferences must leave the legacy records intact"),
  };
}

test("the first visible chat's saved positions take precedence over other legacy chats", () => {
  const existing = storage([
    [legacyKey("other"), { claude: second, codex: null }],
    [legacyKey("visible"), { claude: first, codex: null }],
  ]);
  assert.deepEqual(readPlaygroundPreferences(existing, "host", "visible").positions, {
    claude: first, codex: null, custom: null,
  });
});

test("a chat with default positions can recover a previous personalized layout", () => {
  const existing = storage([
    [legacyKey("visible"), { claude: null, codex: null, custom: null }],
    [legacyKey("other"), { claude: { x: -1, y: 0.5 }, codex: null, custom: second }],
  ]);
  assert.deepEqual(readPlaygroundPreferences(existing, "host", "visible").positions, {
    claude: null, codex: null, custom: second,
  });
});

test("saved shared preferences take precedence, including an explicit position reset", () => {
  const shared = { positions: { claude: null, codex: null, custom: null }, choice: "both", armed: false, muted: true };
  const existing = storage([
    [legacyKey("visible"), { claude: first, codex: null }],
    [sharedKey, shared],
  ]);
  assert.deepEqual(readPlaygroundPreferences(existing, "host", "visible"), shared);
  assert.deepEqual(readPlaygroundPreferences(existing, "host", "other"), shared);
});
