import type { CollectionStore, SingletonStore } from "./types";

const hasStorage = () => typeof window !== "undefined" && !!window.localStorage;

function readJson<T>(key: string): T | null {
  if (!hasStorage()) return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw new Error("This browser's storage is full. Delete old records or use a smaller logo.");
  }
}

/** A list of records kept in localStorage under one key. `seed` fills it on first use. */
export function createLocalCollection<T extends { id: string }>(
  key: string,
  seed?: () => T[],
): CollectionStore<T> {
  const load = (): T[] => {
    const existing = readJson<T[]>(key);
    if (existing) return existing;
    if (!seed || !hasStorage()) return [];
    const initial = seed();
    writeJson(key, initial);
    return initial;
  };
  return {
    async list() {
      return load();
    },
    async get(id) {
      return load().find((item) => item.id === id) ?? null;
    },
    async upsert(item) {
      const all = load();
      const index = all.findIndex((existing) => existing.id === item.id);
      if (index >= 0) all[index] = item;
      else all.push(item);
      writeJson(key, all);
      return item;
    },
    async remove(id) {
      writeJson(
        key,
        load().filter((item) => item.id !== id),
      );
    },
  };
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Stored values win; keys missing from an older save fall back to the defaults (one level deep). */
function mergeDefaults<T extends object>(defaults: T, stored: Record<string, unknown>): T {
  const result: Record<string, unknown> = { ...(defaults as Record<string, unknown>) };
  for (const [key, value] of Object.entries(stored)) {
    const base = result[key];
    result[key] = isPlainObject(base) && isPlainObject(value) ? { ...base, ...value } : value;
  }
  return result as T;
}

/** A single settings object kept in localStorage; missing keys fall back to `defaults`. */
export function createLocalSingleton<T extends object>(key: string, defaults: T): SingletonStore<T> {
  return {
    async read() {
      return mergeDefaults(defaults, readJson<Record<string, unknown>>(key) ?? {});
    },
    async write(value) {
      writeJson(key, value);
      return value;
    },
  };
}
