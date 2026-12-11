import { useSyncExternalStore } from "react";
import { z } from "zod";
import { defaultPositions, type MascotPosition } from "./mascot-position";
import type { MascotKind } from "./wardrobe";

const storageKey = "paseo-playground:preferences";
const legacyPrefix = "paseo-playground:positions:";
const positionSchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).nullable().catch(null);
const positionsSchema = z.object({ claude: positionSchema, codex: positionSchema, custom: positionSchema });
const preferencesSchema = z.object({
  positions: positionsSchema.catch(defaultPositions),
  choice: z.enum(["all", "both", "claude", "codex", "custom"]).catch("all"),
  armed: z.boolean().catch(true),
  muted: z.boolean().catch(false),
});
type Preferences = z.infer<typeof preferencesSchema>;
type PreferenceStorage = {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};
type StorageChange = { key: string | null };
declare const localStorage: PreferenceStorage;
declare const window: {
  addEventListener(type: "storage", listener: (event: StorageChange) => void): void;
  removeEventListener(type: "storage", listener: (event: StorageChange) => void): void;
};

const defaults: Preferences = { positions: defaultPositions, choice: "all", armed: true, muted: false };
let preferences: Preferences | undefined;
let initialized = false;
const listeners = new Set<() => void>();

function storedJson(storage: PreferenceStorage, key: string): unknown {
  try {
    return JSON.parse(storage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function readShared(storage: PreferenceStorage) {
  const parsed = preferencesSchema.safeParse(storedJson(storage, storageKey));
  return parsed.success ? parsed.data : undefined;
}

function readLegacy(storage: PreferenceStorage, key: string) {
  const parsed = positionsSchema.safeParse(storedJson(storage, key));
  return parsed.success && Object.values(parsed.data).some((position) => position !== null) ? parsed.data : undefined;
}

export function readPlaygroundPreferences(storage: PreferenceStorage, hostId: string, agentId: string): Preferences {
  const stored = readShared(storage);
  if (stored) return stored;
  const preferredKey = legacyPrefix + hostId + ":" + agentId;
  const preferred = readLegacy(storage, preferredKey);
  if (preferred) return { ...defaults, positions: preferred };
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(legacyPrefix) || key === preferredKey) continue;
    const positions = readLegacy(storage, key);
    if (positions) return { ...defaults, positions };
  }
  return defaults;
}

function getPreferences(hostId: string, agentId: string) {
  if (preferences) return preferences;
  try {
    preferences = readPlaygroundPreferences(localStorage, hostId, agentId);
  } catch {
    preferences = defaults;
  }
  return preferences;
}

function notify() {
  listeners.forEach((listener) => listener());
}

function acceptPreferences(next: Preferences) {
  const previous = preferences?.positions;
  const positionsMatch = previous && (Object.keys(defaultPositions) as MascotKind[]).every((kind) => {
    const before = previous[kind];
    const after = next.positions[kind];
    return before?.x === after?.x && before?.y === after?.y;
  });
  preferences = positionsMatch ? { ...next, positions: previous } : next;
  return preferences;
}

function persist(next: Preferences) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {}
}

function storageChanged(event: StorageChange) {
  if (event.key !== storageKey && event.key !== null) return;
  try {
    acceptPreferences(readShared(localStorage) ?? defaults);
    notify();
  } catch {}
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    if (typeof window !== "undefined") window.addEventListener("storage", storageChanged);
    try {
      const stored = readShared(localStorage);
      if (stored) acceptPreferences(stored);
      else if (!initialized && preferences) persist(preferences);
    } catch {}
    initialized = true;
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined" && listeners.size === 0) {
      window.removeEventListener("storage", storageChanged);
    }
  };
}

export function usePlaygroundPreferences(hostId: string, agentId: string) {
  return useSyncExternalStore(subscribe, () => getPreferences(hostId, agentId), () => defaults);
}

function updatePreferences(change: (current: Preferences) => Partial<Preferences>) {
  let current = preferences ?? defaults;
  try {
    current = readShared(localStorage) ?? current;
  } catch {}
  persist(acceptPreferences({ ...current, ...change(current) }));
  notify();
}

export function setPlaygroundPreferences(change: Partial<Preferences>) {
  updatePreferences(() => change);
}

export function setSharedMascotPosition(kind: MascotKind, position: MascotPosition) {
  updatePreferences(({ positions }) => ({ positions: { ...positions, [kind]: position } }));
}
