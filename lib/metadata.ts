import { chatJson, llmConfigured } from "./llm";
import { normalizeHashtags } from "./utils";
import type { Clip } from "./types";

export type Metadata = {
  title: string;
  description: string;
  hashtags: string[];
};

const MAX_TITLE = 100;

function stripTags(s: string): string {
  return s.replace(/[#@]\S+/g, "").replace(/\s+/g, " ").trim();
}

export async function generateMetadata(clip: {
  text: string;
  hook: string;
  title: string;
}): Promise<Metadata> {
  if (!llmConfigured() || !clip.text) return fallbackMetadata(clip);

  const res = await chatJson<{ title: string; description: string; hashtags: string[] }>(
    [
      {
        role: "system",
        content:
          "You write metadata for YouTube Shorts, Instagram Reels and Facebook Reels. " +
          "Titles must be under 90 characters, curiosity-driven but not clickbait lies. " +
          "Descriptions: 2 short lines, first line repeats the value, second line is a CTA. " +
          "Hashtags: 8-12 relevant tags, mix of broad and specific, always include #shorts #reels. " +
          "Return JSON only.",
      },
      {
        role: "user",
        content:
          `Clip transcript:\n"""${clip.text.slice(0, 2200)}"""\n\n` +
          `Existing hook: ${clip.hook}\n\n` +
          'Respond as {"title":"...","description":"...","hashtags":["#shorts","#..."]}',
      },
    ],
    { maxTokens: 600, temperature: 0.6 },
  );

  if (!res?.title) return fallbackMetadata(clip);

  const hashtags = normalizeHashtags(res.hashtags || []).slice(0, 12);
  if (!hashtags.some((h) => h.toLowerCase() === "#shorts")) hashtags.unshift("#shorts");
  if (!hashtags.some((h) => h.toLowerCase() === "#reels")) hashtags.unshift("#reels");

  return {
    title: cleanTitle(res.title),
    description: String(res.description || "").slice(0, 4000),
    hashtags,
  };
}

export function fallbackMetadata(clip: { text: string; hook: string; title: string }): Metadata {
  const base = stripTags(clip.title || clip.hook || "Short clip");
  const title = cleanTitle(base || "Short clip");
  const tags = extractTags(clip.text + " " + base);
  const description = clip.text
    ? `${clip.hook}\n\n${clip.text.slice(0, 220).trim()}...`
    : clip.hook || base;
  return { title, description, hashtags: tags };
}

function cleanTitle(raw: string): string {
  let t = stripTags(String(raw)).replace(/["“”]/g, "").replace(/\s+/g, " ").trim();
  if (t.length > MAX_TITLE) t = t.slice(0, MAX_TITLE - 1).trimEnd() + "…";
  return t || "Short clip";
}

const STOP = new Set(
  ("the a an and or but if then than that this these those is are was were be been being to of in on for with at by from as it its i you he she we they me my your our this what which who how why when where all any some more most other into about over under again very just so not no do does did doing have has had having will would can could should may might must here there out up down off".split(
    " ",
  )),
);

function extractTags(text: string): string[] {
  const counts = new Map<string, number>();
  for (const raw of text.toLowerCase().split(/[^a-z0-9\u0900-\u097F]+/)) {
    if (raw.length < 4 || STOP.has(raw)) continue;
    counts.set(raw, (counts.get(raw) || 0) + 1);
  }
  const top = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 8)
    .map(([w]) => w);
  return normalizeHashtags(["#shorts", "#reels", "#viral", ...top]);
}

/** Assemble the final caption text used for posting (description + hashtags). */
export function composeCaption(clip: Pick<Clip, "description" | "hashtags">, cta = "", addHashtags = true): string {
  const parts = [clip.description?.trim()].filter(Boolean) as string[];
  if (cta) parts.push(cta.trim());
  if (addHashtags && clip.hashtags.length) parts.push(clip.hashtags.join(" "));
  return parts.join("\n\n").slice(0, 2200);
}
