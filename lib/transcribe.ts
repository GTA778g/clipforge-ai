import { promises as fs } from "node:fs";
import path from "node:path";
import { env } from "./env";
import { run } from "./run";
import { sliceAudio } from "./media";
import type { Segment, Transcript, Word } from "./types";

const CHUNK_SECONDS = 600; // 10 minutes keeps each request well under API limits

export async function transcribe(audioPath: string, durationSec: number, workDir: string): Promise<Transcript> {
  if (env.transcribeProvider === "local") {
    return transcribeLocal(audioPath, durationSec);
  }
  return transcribeOpenAI(audioPath, durationSec, workDir);
}

async function transcribeLocal(audioPath: string, durationSec: number): Promise<Transcript> {
  const script = path.join(process.cwd(), "scripts", "transcribe_local.py");
  const { stdout } = await run(
    env.python,
    [script, "--input", audioPath, "--model", env.whisperModel],
    { timeoutMs: 90 * 60 * 1000 },
  );
  const parsed = JSON.parse(stdout) as {
    language?: string;
    segments: Segment[];
    words?: Word[];
  };
  return normalize({
    language: parsed.language,
    segments: parsed.segments || [],
    words: parsed.words || [],
    durationSec,
    provider: "faster-whisper",
  });
}

async function transcribeOpenAI(audioPath: string, durationSec: number, workDir: string): Promise<Transcript> {
  if (!env.openaiApiKey) {
    throw new Error(
      "Transcription needs OPENAI_API_KEY (or set TRANSCRIBE_PROVIDER=local with faster-whisper installed).",
    );
  }

  const chunks: { file: string; offset: number }[] = [];
  const count = Math.max(1, Math.ceil(durationSec / CHUNK_SECONDS));
  for (let i = 0; i < count; i++) {
    const offset = i * CHUNK_SECONDS;
    const length = Math.min(CHUNK_SECONDS, Math.max(1, durationSec - offset));
    const out = path.join(workDir, `audio-${i}.wav`);
    if (count === 1) {
      chunks.push({ file: audioPath, offset: 0 });
      break;
    }
    await sliceAudio(audioPath, offset, length, out);
    chunks.push({ file: out, offset });
  }

  const allSegments: Segment[] = [];
  const allWords: Word[] = [];
  let language: string | undefined;

  for (const chunk of chunks) {
    const body = new FormData();
    const buf = await fs.readFile(chunk.file);
    body.append("file", new Blob([buf], { type: "audio/wav" }), path.basename(chunk.file));
    body.append("model", "whisper-1");
    body.append("response_format", "verbose_json");
    body.append("timestamp_granularities[]", "segment");
    body.append("timestamp_granularities[]", "word");

    const res = await fetch(`${env.llmBaseUrl}/audio/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.openaiApiKey}` },
      body,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`Transcription failed (${res.status}): ${text.slice(0, 500)}`);
    }
    const json: any = await res.json();
    language = language || json.language;

    for (const s of json.segments || []) {
      allSegments.push({
        start: Number(s.start) + chunk.offset,
        end: Number(s.end) + chunk.offset,
        text: String(s.text || "").trim(),
      });
    }
    for (const w of json.words || []) {
      allWords.push({
        start: Number(w.start) + chunk.offset,
        end: Number(w.end) + chunk.offset,
        text: String(w.word || "").trim(),
      });
    }
    if (chunk.file !== audioPath) await fs.unlink(chunk.file).catch(() => undefined);
  }

  return normalize({ language, segments: allSegments, words: allWords, durationSec, provider: "openai" });
}

function normalize(input: {
  language?: string;
  segments: Segment[];
  words: Word[];
  durationSec: number;
  provider: string;
}): Transcript {
  let segments = input.segments.filter((s) => s.text && s.end > s.start);
  let words = input.words.filter((w) => w.text && w.end >= w.start);

  // Some local models return words but no segments.
  if (!segments.length && words.length) {
    segments = groupWordsIntoSegments(words);
  }
  // Some providers return segments but no word timings: distribute words evenly.
  if (!words.length && segments.length) {
    words = segments.flatMap((s) => {
      const parts = s.text.split(/\s+/).filter(Boolean);
      const span = (s.end - s.start) / Math.max(1, parts.length);
      return parts.map((text, i) => ({
        start: s.start + i * span,
        end: s.start + (i + 1) * span,
        text,
      }));
    });
  }
  // Clamp to the real duration so captions never run past the end.
  const max = input.durationSec || Infinity;
  words = words.filter((w) => w.start < max).map((w) => ({ ...w, end: Math.min(w.end, max) }));
  segments = segments.filter((s) => s.start < max);

  return {
    text: segments.map((s) => s.text).join(" ").replace(/\s+/g, " ").trim(),
    language: input.language,
    segments,
    words,
    provider: input.provider,
  };
}

function groupWordsIntoSegments(words: Word[]): Segment[] {
  const out: Segment[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (!cur.length) return;
    out.push({
      start: cur[0].start,
      end: cur[cur.length - 1].end,
      text: cur.map((w) => w.text).join(" "),
      words: cur,
    });
    cur = [];
  };
  for (const w of words) {
    cur.push(w);
    const len = cur.map((x) => x.text).join(" ").length;
    if (len > 90 || /[.!?]$/.test(w.text)) flush();
  }
  flush();
  return out;
}

/** Words that fall inside [start, end], re-based to start at 0. */
export function wordsInRange(words: Word[], start: number, end: number): Word[] {
  return words
    .filter((w) => w.end > start && w.start < end)
    .map((w) => ({
      start: Math.max(0, w.start - start),
      end: Math.max(0.05, Math.min(end, w.end) - start),
      text: w.text,
    }))
    .filter((w) => w.end > w.start);
}
