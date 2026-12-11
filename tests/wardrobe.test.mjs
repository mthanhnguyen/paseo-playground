import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const storageKey = "paseo-playground:wardrobe";
const claudeDrawing = "1" + "0".repeat(1023);
const codexDrawing = "2" + "0".repeat(1023);
const legacyLook = {
  facing: "left",
  shape: "round",
  art: "drawing",
  skin: "mint",
  clothes: "jacket",
  hat: "crown",
  name: "Existing mascot",
};

// Resolve the same extensionless TypeScript paths that the Paseo bundler resolves.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.includes("/client/wardrobe.ts?") && specifier.startsWith("./")) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});
test.after(() => hooks.deregister());

let moduleNumber = 0;

async function withWardrobe(initial, run) {
  let stored = JSON.stringify(initial);
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) => key === storageKey ? stored : null,
      setItem: (key, value) => { if (key === storageKey) stored = value; },
    },
  });
  const load = () => import(`../client/wardrobe.ts?storage=${moduleNumber++}`);
  try {
    await run(await load(), () => JSON.parse(stored), load);
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
    else delete globalThis.localStorage;
  }
}

test("the first active legacy drawing becomes Custom and both preset looks keep their data", async () => {
  const claude = { ...legacyLook, drawing: claudeDrawing };
  const codex = { ...legacyLook, drawing: codexDrawing, name: "Other mascot" };
  await withWardrobe({ claude, codex }, ({ setMascotLook }, stored) => {
    setMascotLook("custom", { name: "Custom mascot" });

    assert.equal(stored().custom.drawing, claudeDrawing);
    assert.equal(stored().custom.facing, "left");
    assert.equal(stored().custom.art, "drawing");
    assert.deepEqual(stored().claude, { ...claude, art: "preset", scale: 1 });
    assert.deepEqual(stored().codex, { ...codex, art: "preset", scale: 1 });
  });
});

test("an inactive Claude drawing stays archived while an active Codex drawing becomes Custom", async () => {
  const claude = { ...legacyLook, drawing: claudeDrawing, art: "preset" };
  const codex = { ...legacyLook, drawing: codexDrawing, facing: "back" };
  await withWardrobe({ claude, codex }, ({ setMascotLook }, stored) => {
    setMascotLook("custom", { name: "Custom mascot" });

    assert.equal(stored().custom.drawing, codexDrawing);
    assert.equal(stored().custom.facing, "front");
    assert.equal(stored().claude.drawing, claudeDrawing);
  });
});

test("an explicitly empty Custom stays empty and keeps its scale across reloads", async () => {
  const claude = { ...legacyLook, drawing: claudeDrawing };
  await withWardrobe({ claude, custom: { drawing: null } }, async ({ setMascotLook }, stored, load) => {
    setMascotLook("custom", { name: "Custom mascot" });
    assert.equal(stored().custom.drawing, null);
    assert.equal(stored().custom.scale, 1.25);

    setMascotLook("custom", { scale: 20 });
    const reloaded = await load();
    reloaded.setMascotLook("custom", { drawing: codexDrawing });
    assert.equal(stored().custom.scale, 3);
    assert.equal(stored().custom.drawing, codexDrawing);
    assert.equal(stored().claude.drawing, claudeDrawing);

    reloaded.setMascotLook("custom", { scale: 0.5 });
    assert.equal(stored().custom.scale, 0.75);
  });
});

test("preset sizes persist across reloads and each preset resets to its original size", async () => {
  await withWardrobe({}, async ({ setMascotLook }, stored, load) => {
    setMascotLook("claude", { scale: 1.75 });
    setMascotLook("codex", { scale: 2.25 });

    const reloaded = await load();
    reloaded.setMascotLook("custom", { name: "Custom mascot" });
    assert.equal(stored().claude.scale, 1.75);
    assert.equal(stored().codex.scale, 2.25);

    reloaded.setMascotLook("claude", reloaded.originalLook);
    assert.equal(stored().claude.scale, 1);
    assert.equal(stored().codex.scale, 2.25);
  });
});

test("preset scales are clamped when loaded or updated", async () => {
  await withWardrobe({ claude: { scale: 0.5 }, codex: { scale: 5 } }, ({ setMascotLook }, stored) => {
    setMascotLook("custom", { name: "Custom mascot" });
    assert.equal(stored().claude.scale, 0.75);
    assert.equal(stored().codex.scale, 3);

    setMascotLook("claude", { scale: 20 });
    setMascotLook("codex", { scale: 0.1 });
    assert.equal(stored().claude.scale, 3);
    assert.equal(stored().codex.scale, 0.75);
  });
});
