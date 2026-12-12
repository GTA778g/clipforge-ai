import { readDb, mutateDb } from "@/lib/db";
import { json, fail } from "@/lib/http";
import { clamp } from "@/lib/utils";
import type { ReframeMode } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const db = await readDb();
  return json({ settings: db.settings });
}

export async function PATCH(request: Request) {
  let body: Record<string, any>;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid JSON");
  }

  const settings = await mutateDb((db) => {
    const s = db.settings;
    if (body.clipMinSeconds !== undefined) s.clipMinSeconds = clamp(Number(body.clipMinSeconds) || 20, 8, 55);
    if (body.clipMaxSeconds !== undefined) s.clipMaxSeconds = clamp(Number(body.clipMaxSeconds) || 60, 15, 60);
    if (s.clipMaxSeconds < s.clipMinSeconds) s.clipMaxSeconds = s.clipMinSeconds;
    if (body.maxClipsPerVideo !== undefined) s.maxClipsPerVideo = clamp(Number(body.maxClipsPerVideo) || 8, 1, 30);
    if (body.reframe !== undefined && ["blur", "center", "face"].includes(body.reframe)) {
      s.reframe = body.reframe as ReframeMode;
    }
    if (body.burnCaptions !== undefined) s.burnCaptions = Boolean(body.burnCaptions);
    if (body.captionHighlight !== undefined) s.captionHighlight = String(body.captionHighlight).slice(0, 9);
    if (body.captionFontSize !== undefined) s.captionFontSize = clamp(Number(body.captionFontSize) || 68, 32, 120);
    if (body.addHashtags !== undefined) s.addHashtags = Boolean(body.addHashtags);
    if (body.cta !== undefined) s.cta = String(body.cta).slice(0, 300);
    if (body.privacy !== undefined && ["public", "unlisted", "private"].includes(body.privacy)) {
      s.privacy = body.privacy;
    }
    if (body.autoPublish && typeof body.autoPublish === "object") {
      s.autoPublish = { ...s.autoPublish, ...body.autoPublish };
    }
    return s;
  });

  return json({ settings });
}
