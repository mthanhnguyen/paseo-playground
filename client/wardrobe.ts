import { useSyncExternalStore } from "react";
import { z } from "zod";
import { isMascotDrawing } from "./mascot-drawing";
import { constrainMascotScale, defaultCustomScale } from "./mascot-position";

export type PresetMascotKind = "claude" | "codex";
export type MascotKind = PresetMascotKind | "custom";
export const maxMascotNameLength = 24;

const defaultPresetScale = 1;
const scaleSchema = z.number().transform(constrainMascotScale);
const presetScaleSchema = scaleSchema.catch(defaultPresetScale);
const customScaleSchema = scaleSchema.catch(defaultCustomScale);
const lookSchema = z.object({
  facing: z.enum(["front", "left", "right", "back"]).catch("front"),
  shape: z.enum(["classic", "round", "robot"]).catch("classic"),
  art: z.enum(["preset", "drawing"]).catch("preset"),
  drawing: z.string().refine(isMascotDrawing).nullable().catch(null),
  skin: z.enum(["original", "rose", "mint", "violet", "sunset", "ocean", "slate"]).catch("original"),
  clothes: z.enum(["none", "hoodie", "jacket", "raincoat", "space", "tux"]).catch("none"),
  hat: z.enum(["none", "cap", "beanie", "crown", "bucket", "helmet", "wizard"]).catch("none"),
  name: z.string().max(maxMascotNameLength).catch(""),
  scale: presetScaleSchema,
});

export type MascotLook = z.infer<typeof lookSchema>;
export const originalLook: MascotLook = {
  facing: "front",
  shape: "classic",
  art: "preset",
  drawing: null,
  skin: "original",
  clothes: "none",
  hat: "none",
  name: "",
  scale: defaultPresetScale,
};
export const originalCustomLook: MascotLook = { ...originalLook, scale: defaultCustomScale };
const wardrobeSchema = z.object({
  claude: lookSchema.catch(originalLook),
  codex: lookSchema.catch(originalLook),
  custom: lookSchema.extend({ scale: customScaleSchema }).catch(originalCustomLook).optional(),
});
const storageKey = "paseo-playground:wardrobe";
const defaults: Record<MascotKind, MascotLook> = { claude: originalLook, codex: originalLook, custom: originalCustomLook };
declare const localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void };
type StorageChange = { key: string | null };
declare const window: {
  addEventListener(type: "storage", listener: (event: StorageChange) => void): void;
  removeEventListener(type: "storage", listener: (event: StorageChange) => void): void;
};

function asCustomLook(look: MascotLook): MascotLook {
  return {
    ...look,
    art: look.drawing ? "drawing" : "preset",
    facing: look.facing === "back" ? "front" : look.facing,
  };
}

function readWardrobe() {
  try {
    const stored = wardrobeSchema.safeParse(JSON.parse(localStorage.getItem(storageKey) ?? "null"));
    if (stored.success) {
      const { claude, codex, custom } = stored.data;
      // Keep both legacy drawings on their original records so the editor can still open them.
      const legacy = [claude, codex].find((look) => look.art === "drawing" && look.drawing);
      const customLook = custom ?? (legacy
        ? { ...originalCustomLook, drawing: legacy.drawing, facing: legacy.facing }
        : originalCustomLook);
      return {
        claude: { ...claude, art: "preset" },
        codex: { ...codex, art: "preset" },
        custom: asCustomLook(customLook),
      } satisfies Record<MascotKind, MascotLook>;
    }
  } catch {}
}

let wardrobe: typeof defaults | undefined;
const listeners = new Set<() => void>();

function getWardrobe() {
  wardrobe ??= readWardrobe() ?? defaults;
  return wardrobe;
}

function storageChanged(event: StorageChange) {
  if (event.key !== storageKey && event.key !== null) return;
  wardrobe = readWardrobe() ?? defaults;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (typeof window !== "undefined" && listeners.size === 1) {
    wardrobe = readWardrobe() ?? wardrobe;
    window.addEventListener("storage", storageChanged);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined" && listeners.size === 0) {
      window.removeEventListener("storage", storageChanged);
    }
  };
}

export function useWardrobe() {
  return useSyncExternalStore(subscribe, getWardrobe, () => defaults);
}

export function setMascotLook(kind: MascotKind, change: Partial<MascotLook>) {
  const current = readWardrobe() ?? getWardrobe();
  const changed = { ...current[kind], ...change };
  const look = kind === "custom"
    ? asCustomLook({ ...changed, scale: customScaleSchema.parse(changed.scale) })
    : { ...changed, art: "preset", scale: presetScaleSchema.parse(changed.scale), drawing: current[kind].drawing };
  wardrobe = { ...current, [kind]: look };
  try {
    localStorage.setItem(storageKey, JSON.stringify(wardrobe));
  } catch {}
  listeners.forEach((listener) => listener());
}
