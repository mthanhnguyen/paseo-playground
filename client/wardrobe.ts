import { useSyncExternalStore } from "react";
import { z } from "zod";

export type MascotKind = "claude" | "codex";
export const maxMascotNameLength = 24;

const lookSchema = z.object({
  facing: z.enum(["front", "left", "right", "back"]),
  shape: z.enum(["classic", "round", "robot"]).catch("classic"),
  skin: z.enum(["original", "rose", "mint", "violet", "sunset", "ocean", "slate"]),
  clothes: z.enum(["none", "hoodie", "jacket", "raincoat", "space", "tux"]),
  hat: z.enum(["none", "cap", "beanie", "crown", "bucket", "helmet", "wizard"]),
  name: z.string().max(maxMascotNameLength).catch(""),
});

export type MascotLook = z.infer<typeof lookSchema>;
export const originalLook: MascotLook = { facing: "front", shape: "classic", skin: "original", clothes: "none", hat: "none", name: "" };
const wardrobeSchema = z.object({
  claude: lookSchema.catch(originalLook),
  codex: lookSchema.catch(originalLook),
});
const storageKey = "paseo-playground:wardrobe";
const defaults = { claude: originalLook, codex: originalLook };
declare const localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void };

function readWardrobe() {
  try {
    const stored = wardrobeSchema.safeParse(JSON.parse(localStorage.getItem(storageKey) ?? "null"));
    if (stored.success) return stored.data;
  } catch {}
  return defaults;
}

let wardrobe: typeof defaults | undefined;
const listeners = new Set<() => void>();

function getWardrobe() {
  wardrobe ??= readWardrobe();
  return wardrobe;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useWardrobe() {
  return useSyncExternalStore(subscribe, getWardrobe, () => defaults);
}

export function setMascotLook(kind: MascotKind, change: Partial<MascotLook>) {
  const current = getWardrobe();
  wardrobe = { ...current, [kind]: { ...current[kind], ...change } };
  try {
    localStorage.setItem(storageKey, JSON.stringify(wardrobe));
  } catch {}
  listeners.forEach((listener) => listener());
}
