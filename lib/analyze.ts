import { clamp } from "./utils";
import { chatJson, llmConfigured } from "./llm";
import type { Transcript, Word } from "./types";

export type Candidate = {
  start: number;
  end: number;
  score: number;
  hook: string;
  reason: string;
  title: string;
  text: string;
};

type Unit = { start: number; end: number; text: string };

const HOOK_WORDS = [
  "secret", "mistake", "never", "always", "best", "worst", "biggest", "fastest",
  "how", "why", "what", "truth", "nobody", "everyone", "stop", "start", "avoid",
  "hack", "trick", "rule", "mistake", "problem", "solution", "result", "proof",
  "actually", "literally", "insane", "crazy", "shocking", "important", "remember",
  "listen", "look", "imagine", "if you", "you need", "you should", "the reason",
];

const FILLER = ["um", "uh", "erm", "you know", "like,", "so yeah"];

/** Split transcript segments into sentence-like units (max ~18s each). */
function buildUnits(transcript: Transcript): Unit[] {
  const units: Unit[] = [];
  for (const seg of transcript.segments) {
    const parts = seg.text
      .replace(/\s+/g, " ")
      .split(/(?<=[.!?…])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length <= 1) {
      units.push({ start: seg.start, end: seg.end, text: seg.text.trim() });
      continue;
    }
    const totalChars = parts.join(" ").length || 1;
    let cursor = seg.start;
    for (const part of parts) {
      const share = (part.length / totalChars) * (seg.end - seg.start);
      units.push({ start: cursor, end: cursor + share, text: part });
      cursor += share;
    }
  }
  return units.filter((u) => u.text.length > 2 && u.end > u.start);
}

function heuristicScore(win: Unit[], duration: number, wordsPerSec: number): number {
  const text = win.map((u) => u.text).join(" ").toLowerCase();
  let score = 42;

  if (wordsPerSec > 2.2) score += 10;
  if (wordsPerSec > 3.0) score += 5;
  if (wordsPerSec < 1.2) score -= 12;

  const hits = HOOK_WORDS.filter((w) => text.includes(w)).length;
  score += Math.min(18, hits * 4);

  if (/\?/.test(text)) score += 6;
  if (/[!]/.test(text)) score += 3;
  if (/\b\d+([.,]\d+)?\b/.test(text)) score += 6;
  if (/\b(but|however|because|so that|therefore)\b/.test(text)) score += 2;
  if (/\b(you|your|we|our)\b/.test(text)) score += 4;
  if (/\b(subscribe|like and|comment below|link in)\b/.test(text)) score -= 6;
  if (FILLER.some((f) => text.includes(f))) score -= 3;

  const ideal = 38;
  score -= Math.abs(duration - ideal) * 0.25;
  return clamp(Math.round(score), 1, 98);
}

/** Greedy windows that respect sentence boundaries and the 20-60s window. */
function buildWindows(units: Unit[], min: number, max: number): Unit[][] {
  const windows: Unit[][] = [];
  let i = 0;
  while (i < units.length) {
    let j = i;
    const cur: Unit[] = [];
    while (j < units.length) {
      const start = units[i].start;
      const end = units[j].end;
      if (end - start > max && cur.length > 0) break;
      cur.push(units[j]);
      j++;
      if (end - start >= min) {
        // Close on a strong sentence ending when possible.
        const endsClean = /[.!?…]$/.test(units[j - 1].text);
        if (endsClean && end - start >= min) break;
        if (end - start >= max * 0.85) break;
      }
    }
    if (cur.length && cur[cur.length - 1].end - cur[0].start >= min * 0.6) {
      windows.push(cur);
    }
    const advance = Math.max(1, Math.floor(cur.length / 2));
    i = cur.length ? i + advance : i + 1;
  }
  return windows;
}

export async function findHighlights(transcript: Transcript, opts: {
  minSeconds: number;
  maxSeconds: number;
  maxClips: number;
  totalDuration: number;
}): Promise<Candidate[]> {
  const units = buildUnits(transcript);
  const min = opts.minSeconds;
  const max = Math.min(opts.maxSeconds, 60);

  if (units.length === 0) {
    return fallbackCandidates(transcript, opts);
  }

  const windows = buildWindows(units, min, max);
  const wordCount = transcript.words.length || transcript.text.split(/\s+/).length;
  const overallWps = wordCount / Math.max(1, opts.totalDuration);

  const scored: Candidate[] = windows.map((win) => {
    const start = win[0].start;
    const end = win[win.length - 1].end;
    const duration = end - start;
    const text = win.map((u) => u.text).join(" ").trim();
    let wordCountInWindow = 0;
    for (const u of win) wordCountInWindow += u.text.split(/\s+/).length;
    const wps = wordCountInWindow / Math.max(1, duration);
    const score = heuristicScore(win, duration, Math.max(wps, overallWps * 0.6));
    return {
      start,
      end,
      score,
      hook: makeHook(text),
      reason: "",
      title: makeHook(text),
      text,
    };
  });

  let refined = scored;
  if (llmConfigured()) {
    refined = await llmRescore(scored);
  }

  const selected = selectNonOverlapping(refined, opts.maxClips);
  return selected.map((c) => snapToWords(c, transcript.words, min, max, opts.totalDuration));
}

function makeHook(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const first = clean.split(/(?<=[.!?])\s/)[0] || clean;
  const words = first.split(" ").slice(0, 12).join(" ");
  return words.length > 3 ? words : clean.split(" ").slice(0, 10).join(" ");
}

async function llmRescore(cands: Candidate[]): Promise<Candidate[]> {
  const out = [...cands];
  const batchSize = 10;
  for (let i = 0; i < cands.length; i += batchSize) {
    const batch = cands.slice(i, i + batchSize);
    const payload = batch.map((c, idx) => ({
      id: idx,
      duration: Math.round(c.end - c.start),
      transcript: c.text.slice(0, 900),
    }));

    const res = await chatJson<{
      clips: { id: number; score: number; hook: string; reason: string; title?: string }[];
    }>(
      [
        {
          role: "system",
          content:
            "You are a short-form video editor who has grown channels to millions of views. " +
            "You pick the moments from long videos that would work as standalone YouTube Shorts / Reels. " +
            "Score 0-100 for scroll-stopping power, self-contained story, emotional pull and clarity. " +
            "Be strict: 90+ only for genuinely viral moments. Return JSON.",
        },
        {
          role: "user",
          content:
            `Score each candidate clip.\n\n${JSON.stringify(payload)}\n\n` +
            'Respond as {"clips":[{"id":0,"score":87,"hook":"short punchy on-screen hook max 8 words","reason":"why it works","title":"SEO title max 70 chars"}]}',
        },
      ],
      { maxTokens: 3000, temperature: 0.3 },
    );

    if (!res?.clips) continue;
    for (const r of res.clips) {
      const target = out[i + r.id];
      if (!target) continue;
      const llmScore = clamp(Number(r.score) || target.score, 1, 100);
      target.score = Math.round(target.score * 0.35 + llmScore * 0.65);
      if (r.hook) target.hook = String(r.hook).slice(0, 120);
      if (r.reason) target.reason = String(r.reason).slice(0, 300);
      if (r.title) target.title = String(r.title).slice(0, 100);
    }
  }
  return out;
}

function overlapRatio(a: Candidate, b: Candidate): number {
  const overlap = Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
  const shorter = Math.min(a.end - a.start, b.end - b.start);
  return shorter > 0 ? overlap / shorter : 0;
}

function selectNonOverlapping(cands: Candidate[], limit: number): Candidate[] {
  const sorted = [...cands].sort((a, b) => b.score - a.score);
  const picked: Candidate[] = [];
  for (const c of sorted) {
    if (picked.length >= limit) break;
    if (picked.some((p) => overlapRatio(p, c) > 0.22)) continue;
    picked.push(c);
  }
  return picked.sort((a, b) => a.start - b.start);
}

function snapToWords(
  c: Candidate,
  words: Word[],
  min: number,
  max: number,
  totalDuration: number,
): Candidate {
  let start = c.start;
  let end = c.end;

  if (words.length) {
    const before = words.filter((w) => w.start <= start + 0.45);
    if (before.length) start = before[before.length - 1].start;
    const after = words.filter((w) => w.end >= end - 0.45);
    if (after.length) end = after[0].end;
  }

  start = Math.max(0, start - 0.18);
  end = Math.min(totalDuration || end, end + 0.18);

  if (end - start > max) end = start + max;
  if (end - start < min) {
    end = Math.min(totalDuration || start + min, start + min);
    if (end - start < min) start = Math.max(0, end - min);
  }

  return { ...c, start, end };
}

function fallbackCandidates(
  transcript: Transcript,
  opts: { maxClips: number; totalDuration: number; maxSeconds: number },
): Candidate[] {
  const dur = opts.totalDuration;
  if (dur <= opts.maxSeconds) {
    return [
      {
        start: 0,
        end: dur,
        score: 50,
        hook: transcript.text.slice(0, 90) || "Watch this",
        reason: "Full video is already short enough",
        title: transcript.text.slice(0, 70) || "Short clip",
        text: transcript.text,
      },
    ];
  }
  const count = Math.min(opts.maxClips, Math.max(1, Math.floor(dur / opts.maxSeconds)));
  return Array.from({ length: count }, (_, i) => {
    const start = (i * dur) / count;
    return {
      start,
      end: Math.min(dur, start + opts.maxSeconds),
      score: 50 - i,
      hook: "Highlight",
      reason: "Evenly sampled section (no speech detected)",
      title: `Highlight ${i + 1}`,
      text: "",
    };
  });
}
