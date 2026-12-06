import { STORAGE_KEYS } from "@/lib/constants";
import { buildSeed, DB_VERSION, type DB } from "./data/seed";

/** Simulated persistence. Everything in `src/mock` is replaced by real HTTP calls when NEXT_PUBLIC_USE_MOCK=false. */
let cache: DB | null = null;
const hasStorage = () => typeof window !== "undefined" && !!window.localStorage;

export function getDb(): DB {
  if (cache) return cache;
  if (hasStorage()) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.db);
      if (raw) {
        const parsed = JSON.parse(raw) as DB;
        if (parsed.version === DB_VERSION) return (cache = parsed);
      }
    } catch {
      /* corrupted storage: fall through and reseed */
    }
  }
  cache = buildSeed();
  persist();
  return cache;
}

export function persist() {
  if (!cache || !hasStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.db, JSON.stringify(cache));
  } catch {
    /* quota exceeded: keep working in memory */
  }
}

export function resetDb(next?: DB) {
  cache = next ?? buildSeed();
  persist();
  return cache;
}
