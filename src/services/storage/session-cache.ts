import { getSupabaseClient } from "@/lib/supabase";

const PREFIX = "ds.session-cache";
const inflight = new Map<string, Promise<unknown>>();

async function cacheScope() {
  if (typeof window === "undefined") return "server";
  try {
    const { data } = await getSupabaseClient().auth.getSession();
    return data.session?.user.id ?? "anonymous";
  } catch {
    return "anonymous";
  }
}

function cacheKey(scope: string, namespace: string, key: string) {
  return `${PREFIX}:${scope}:${namespace}:${key}`;
}

function currentDayKey(key: string) {
  const now = new Date();
  const day = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  return `${key}:${day}`;
}

export async function readSessionCache<T>(namespace: string, key: string): Promise<T | null> {
  if (typeof window === "undefined") return null;
  const scope = await cacheScope();
  const raw = window.sessionStorage.getItem(cacheKey(scope, namespace, key));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    window.sessionStorage.removeItem(cacheKey(scope, namespace, key));
    return null;
  }
}

export async function writeSessionCache<T>(
  namespace: string,
  key: string,
  value: T,
): Promise<void> {
  if (typeof window === "undefined") return;
  const scope = await cacheScope();
  window.sessionStorage.setItem(cacheKey(scope, namespace, key), JSON.stringify(value));
}

export async function cachedSessionQuery<T>(
  namespace: string,
  key: string,
  loader: () => Promise<T>,
): Promise<T> {
  const cached = await readSessionCache<T>(namespace, key);
  if (cached !== null) return cached;

  const scope = await cacheScope();
  const inflightKey = cacheKey(scope, namespace, key);
  const pending = inflight.get(inflightKey) as Promise<T> | undefined;
  if (pending) return pending;

  const promise = loader().then(async (value) => {
    await writeSessionCache(namespace, key, value);
    return value;
  });
  inflight.set(inflightKey, promise);
  try {
    return await promise;
  } finally {
    inflight.delete(inflightKey);
  }
}

export async function cachedSessionQueryForDay<T>(
  namespace: string,
  key: string,
  loader: () => Promise<T>,
): Promise<T> {
  return cachedSessionQuery(namespace, currentDayKey(key), loader);
}

export async function updateSessionCacheForDay<T>(
  namespace: string,
  key: string,
  update: (value: T) => T,
): Promise<void> {
  if (typeof window === "undefined") return;
  const scope = await cacheScope();
  const storageKey = cacheKey(scope, namespace, currentDayKey(key));
  const raw = window.sessionStorage.getItem(storageKey);
  if (!raw) return;
  try {
    const cached = JSON.parse(raw) as T;
    window.sessionStorage.setItem(storageKey, JSON.stringify(update(cached)));
  } catch {
    window.sessionStorage.removeItem(storageKey);
  }
}

export async function clearSessionCache(namespace?: string): Promise<void> {
  if (typeof window === "undefined") return;
  const scope = await cacheScope();
  const prefix = namespace ? `${PREFIX}:${scope}:${namespace}:` : `${PREFIX}:${scope}:`;
  for (let i = window.sessionStorage.length - 1; i >= 0; i -= 1) {
    const key = window.sessionStorage.key(i);
    if (key?.startsWith(prefix)) window.sessionStorage.removeItem(key);
  }
}
