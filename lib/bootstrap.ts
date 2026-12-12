import { mutateDb, readDb } from "./db";
import { startSource } from "./pipeline";
import { runDuePosts } from "./publish";
import { commandAvailable } from "./run";
import { env } from "./env";
import { ensureDirs } from "./utils";

type GlobalState = { started?: boolean; timer?: NodeJS.Timeout };
const g = globalThis as unknown as { __clipforge?: GlobalState };
const state: GlobalState = (g.__clipforge ||= {});

export async function bootstrap(): Promise<void> {
  if (state.started) return;
  state.started = true;

  await ensureDirs();

  const [ffmpeg, ffprobe, ytdlp, python] = await Promise.all([
    commandAvailable(env.ffmpeg),
    commandAvailable(env.ffprobe),
    commandAvailable(env.ytdlp),
    commandAvailable(env.python),
  ]);

  console.log(
    `[clipforge] binaries ffmpeg=${ffmpeg ? "ok" : "MISSING"} ffprobe=${ffprobe ? "ok" : "MISSING"} ` +
      `yt-dlp=${ytdlp ? "ok" : "MISSING"} python=${python ? "ok" : "MISSING"}`,
  );

  if (!env.tokenSecret) console.warn("[clipforge] TOKEN_SECRET is empty — OAuth tokens are stored unencrypted.");

  // Resume work interrupted by a restart.
  const db = await readDb();
  const unfinished = db.sources.filter((s) => !["done", "error"].includes(s.status));
  for (const src of unfinished) {
    console.log(`[clipforge] resuming source ${src.id} (${src.status})`);
    startSource(src.id);
  }
  await mutateDb((d) => {
    for (const c of d.clips) {
      if (c.status === "rendering") c.status = "pending";
    }
  });

  if (state.timer) clearInterval(state.timer);
  state.timer = setInterval(() => {
    void runDuePosts().catch((e) => console.warn("[scheduler]", e.message));
  }, 60_000);
  void runDuePosts().catch(() => undefined);
}
