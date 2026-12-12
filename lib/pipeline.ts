import { promises as fs } from "node:fs";
import path from "node:path";
import { env } from "./env";
import { mutateDb, readDb } from "./db";
import { enqueue } from "./jobs";
import { downloadVideo } from "./download";
import { extractAudio, probe, renderClipJob } from "./media";
import { transcribe, wordsInRange } from "./transcribe";
import { findHighlights } from "./analyze";
import { generateMetadata } from "./metadata";
import { newId } from "./utils";
import type { Clip, ReframeMode, SourceStatus } from "./types";

type Patch = Partial<{
  status: SourceStatus;
  progress: number;
  stage: string;
  error: string | null;
  title: string;
  durationSec: number;
  width: number;
  height: number;
  filePath: string;
  transcript: unknown;
  clipIds: string[];
}>;

async function patchSource(id: string, patch: Patch): Promise<void> {
  await mutateDb((db) => {
    const src = db.sources.find((s) => s.id === id);
    if (!src) return;
    Object.assign(src, patch, { updatedAt: new Date().toISOString() });
  });
}

export function startSource(sourceId: string): void {
  enqueue(`source:${sourceId}`, () => processSource(sourceId));
}

export async function processSource(sourceId: string): Promise<void> {
  const db = await readDb();
  const source = db.sources.find((s) => s.id === sourceId);
  if (!source) return;
  const settings = db.settings;

  const workDir = path.join(env.mediaDir, sourceId);
  await fs.mkdir(workDir, { recursive: true });

  try {
    let filePath = source.filePath || "";

    // 1) Ingest ------------------------------------------------------------
    if (source.kind === "url" && source.url) {
      await patchSource(sourceId, { status: "downloading", progress: 3, stage: "Downloading video", error: null });
      const dl = await downloadVideo(source.url, workDir, (pct, line) => {
        if (pct % 5 < 0.5) {
          void patchSource(sourceId, { progress: Math.min(25, 3 + pct * 0.22), stage: line.slice(0, 120) });
        }
      });
      filePath = dl.file;
      await patchSource(sourceId, {
        filePath,
        title: source.title && source.title !== "Untitled video" ? source.title : dl.title,
        durationSec: dl.duration || source.durationSec,
        width: dl.width,
        height: dl.height,
      });
    }

    if (!filePath) throw new Error("No source file for this job");

    // 2) Probe ------------------------------------------------------------
    await patchSource(sourceId, { status: "probing", progress: 26, stage: "Reading video" });
    const info = await probe(filePath);
    const duration = info.duration || source.durationSec;
    if (!duration) throw new Error("Could not read video duration");
    await patchSource(sourceId, {
      durationSec: duration,
      width: info.width,
      height: info.height,
      title: source.title === "Untitled video" ? path.basename(filePath) : source.title,
    });

    // 3) Transcribe -------------------------------------------------------
    await patchSource(sourceId, { status: "transcribing", progress: 32, stage: "Extracting audio" });
    const audio = path.join(workDir, "audio.wav");
    const hasAudio = info.hasAudio;
    let transcript = null as Awaited<ReturnType<typeof transcribe>> | null;
    if (hasAudio) {
      await extractAudio(filePath, audio);
      await patchSource(sourceId, { progress: 38, stage: "Transcribing speech" });
      transcript = await transcribe(audio, duration, workDir);
      await patchSource(sourceId, {
        progress: 55,
        stage: `Transcribed ${transcript.words.length} words`,
        transcript,
      });
    } else {
      transcript = { text: "", segments: [], words: [] };
      await patchSource(sourceId, { progress: 55, stage: "No audio track — using visual pacing", transcript });
    }

    // 4) Find highlights --------------------------------------------------
    await patchSource(sourceId, { status: "analyzing", progress: 58, stage: "Finding the best moments" });
    const candidates = await findHighlights(transcript, {
      minSeconds: settings.clipMinSeconds,
      maxSeconds: settings.clipMaxSeconds,
      maxClips: settings.maxClipsPerVideo,
      totalDuration: duration,
    });
    if (!candidates.length) throw new Error("No usable moments found in this video");

    const clips: Clip[] = [];
    for (const cand of candidates) {
      const words = wordsInRange(transcript.words, cand.start, cand.end);
      const base = {
        id: newId("clip"),
        sourceId,
        start: Number(cand.start.toFixed(2)),
        end: Number(cand.end.toFixed(2)),
        duration: Number((cand.end - cand.start).toFixed(2)),
        score: cand.score,
        hook: cand.hook,
        reason: cand.reason,
        title: cand.title,
        description: "",
        hashtags: [],
        reframe: settings.reframe as ReframeMode,
        status: "pending" as const,
        words,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const meta = await generateMetadata({ text: cand.text, hook: cand.hook, title: cand.title });
      clips.push({ ...base, ...meta, words });
    }

    // Remove any previous clips for a re-run.
    await mutateDb((db) => {
      db.clips = db.clips.filter((c) => c.sourceId !== sourceId);
      db.clips.push(...clips);
      const src = db.sources.find((s) => s.id === sourceId);
      if (src) src.clipIds = clips.map((c) => c.id);
    });

    // 5) Render -----------------------------------------------------------
    await patchSource(sourceId, { status: "rendering", progress: 64, stage: `Rendering ${clips.length} clips` });

    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i];
      const pct = 64 + Math.round((i / clips.length) * 34);
      await mutateDb((db) => {
        const c = db.clips.find((x) => x.id === clip.id);
        if (c) c.status = "rendering";
      });
      await patchSource(sourceId, { progress: pct, stage: `Rendering clip ${i + 1}/${clips.length}` });

      const fresh = (await readDb()).clips.find((c) => c.id === clip.id);
      if (!fresh) continue;

      try {
        const result = await renderClipJob({
          clip: fresh,
          sourcePath: filePath,
          clipsDir: env.clipsDir,
          tmpDir: env.tmpDir,
          burnCaptions: settings.burnCaptions,
          highlight: settings.captionHighlight,
          fontSize: settings.captionFontSize,
        });
        await mutateDb((db) => {
          const c = db.clips.find((x) => x.id === clip.id);
          if (!c) return;
          c.status = "ready";
          c.filePath = result.file;
          c.thumbPath = result.thumb;
          c.updatedAt = new Date().toISOString();
        });
      } catch (err) {
        await mutateDb((db) => {
          const c = db.clips.find((x) => x.id === clip.id);
          if (!c) return;
          c.status = "error";
          c.error = (err as Error).message.slice(0, 800);
          c.updatedAt = new Date().toISOString();
        });
      }
    }

    await patchSource(sourceId, { status: "done", progress: 100, stage: `${clips.length} clips ready` });

    // 6) Optional auto-publish -------------------------------------------
    await maybeAutoPublish(sourceId);
  } catch (err) {
    console.error(`[pipeline] ${sourceId} failed`, err);
    await patchSource(sourceId, {
      status: "error",
      stage: "Failed",
      error: (err as Error).message.slice(0, 2000),
    });
  }
}

async function maybeAutoPublish(sourceId: string): Promise<void> {
  const db = await readDb();
  const enabled = Object.entries(db.settings.autoPublish).filter(([, v]) => v).map(([k]) => k);
  if (!enabled.length) return;
  const clips = db.clips.filter((c) => c.sourceId === sourceId && c.status === "ready");
  for (const clip of clips) {
    for (const platform of enabled) {
      if (!db.accounts.some((a) => a.platform === platform)) continue;
      await enqueuePublish(clip.id, platform as any).catch(() => undefined);
    }
  }
}

async function enqueuePublish(clipId: string, platform: any): Promise<void> {
  const { createAndRunPost } = await import("./publish");
  await createAndRunPost(clipId, platform);
}
