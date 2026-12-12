import { readDb } from "@/lib/db";
import { json, fail } from "@/lib/http";
import { getPublicClipUrl } from "@/lib/publicUrl";
import { composeCaption } from "@/lib/metadata";
import { shareUrl } from "@/lib/platforms/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Handy fallback for every platform: copy-paste text + direct links. */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const db = await readDb();
  const clip = db.clips.find((c) => c.id === id);
  if (!clip) return fail("Clip not found", 404);

  const publicUrl = getPublicClipUrl(clip.id);
  const caption = composeCaption(clip, db.settings.cta, db.settings.addHashtags);
  return json({
    title: clip.title,
    caption,
    hashtags: clip.hashtags,
    publicUrl,
    whatsapp: shareUrl(publicUrl, caption),
    telegram: `https://t.me/share/url?url=${encodeURIComponent(publicUrl)}&text=${encodeURIComponent(clip.title)}`,
  });
}
