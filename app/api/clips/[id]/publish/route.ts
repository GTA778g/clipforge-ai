import { readDb } from "@/lib/db";
import { json, fail } from "@/lib/http";
import { createAndRunPost } from "@/lib/publish";
import { getPublicClipUrl } from "@/lib/publicUrl";
import { composeCaption } from "@/lib/metadata";
import { shareUrl } from "@/lib/platforms/whatsapp";
import { PLATFORMS, type Platform } from "@/lib/types";
import { bootstrap } from "@/lib/bootstrap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  await bootstrap();
  const { id } = await ctx.params;
  let body: { platforms?: Platform[]; scheduledAt?: string } = {};
  try {
    body = await request.json();
  } catch {
    // default: every connected platform
  }

  const db = await readDb();
  const clip = db.clips.find((c) => c.id === id);
  if (!clip) return fail("Clip not found", 404);
  if (clip.status !== "ready") return fail("Clip is still rendering", 409);

  const requested = (body.platforms?.length ? body.platforms : PLATFORMS).filter((p) =>
    PLATFORMS.includes(p),
  );

  const results: Record<string, unknown> = {};
  for (const platform of requested) {
    const account = db.accounts.find((a) => a.platform === platform);
    if (!account) {
      if (platform === "whatsapp") {
        results[platform] = {
          ok: false,
          needsAccount: true,
          shareUrl: shareUrl(getPublicClipUrl(clip.id), composeCaption(clip, db.settings.cta)),
        };
      } else {
        results[platform] = { ok: false, error: "Not connected" };
      }
      continue;
    }
    try {
      const scheduledAt = body.scheduledAt ? new Date(body.scheduledAt).toISOString() : undefined;
      const post = await createAndRunPost(clip.id, platform, scheduledAt);
      results[platform] = { ok: true, post };
    } catch (err) {
      results[platform] = { ok: false, error: (err as Error).message };
    }
  }

  return json({ results });
}
