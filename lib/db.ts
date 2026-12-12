import { promises as fs } from "node:fs";
import path from "node:path";
import { env } from "./env";
import type { Db, Settings } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  clipMinSeconds: env.clipMinSeconds,
  clipMaxSeconds: env.clipMaxSeconds,
  maxClipsPerVideo: env.maxClipsPerVideo,
  reframe: "blur",
  burnCaptions: true,
  captionHighlight: "#FFE600",
  captionFontSize: 68,
  autoPublish: { youtube: false, instagram: false, facebook: false, whatsapp: false },
  privacy: "public",
  addHashtags: true,
  cta: "",
};

const dbFile = path.join(env.dataDir, "db.json");

function emptyDb(): Db {
  return { sources: [], clips: [], accounts: [], posts: [], settings: { ...DEFAULT_SETTINGS } };
}

let cache: Db | null = null;
let chain: Promise<unknown> = Promise.resolve();

async function load(): Promise<Db> {
  if (cache) return cache;
  try {
    const raw = await fs.readFile(dbFile, "utf8");
    const parsed = JSON.parse(raw) as Partial<Db>;
    cache = {
      ...emptyDb(),
      ...parsed,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
    } as Db;
  } catch {
    cache = emptyDb();
  }
  return cache;
}

async function save(db: Db): Promise<void> {
  await fs.mkdir(env.dataDir, { recursive: true });
  const tmp = `${dbFile}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db, null, 2), "utf8");
  await fs.rename(tmp, dbFile);
}

/** Serialized read-modify-write. Every mutation goes through here. */
export function mutateDb<T>(fn: (db: Db) => T | Promise<T>): Promise<T> {
  const run = chain.then(async () => {
    const db = await load();
    const result = await fn(db);
    await save(db);
    return result;
  });
  chain = run.catch(() => undefined);
  return run;
}

/** Read-only snapshot (deep-cloned so callers can't mutate the cache). */
export async function readDb(): Promise<Db> {
  await chain.catch(() => undefined);
  const db = await load();
  return structuredClone(db);
}

export async function getSettings(): Promise<Settings> {
  const db = await readDb();
  return db.settings;
}
