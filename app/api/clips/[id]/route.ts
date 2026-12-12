import { mutateDb, readDb } from "@/lib/db";
import { json, fail } from "@/lib/http";
import { normalizeHashtags } from "@/lib/utils";
import type { Clip } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const db = await readDb();
  const clip = db.clips.find((c) => c.id === id);
  if (!clip) return fail("Clip not found", 404);
  return json({ clip });
}

const EDITABLE: (keyof Clip)[] = ["title", "description", "hook", "reframe", "captionFont"];

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid JSON");
  }

  const updated = await mutateDb((db) => {
    const clip = db.clips.find((c) => c.id === id);
    if (!clip) return null;
    for (const key of EDITABLE) {
      if (body[key] !== undefined) (clip as any)[key] = body[key];
    }
    if (body.hashtags !== undefined) clip.hashtags = normalizeHashtags(body.hashtags as any);
    if (typeof clip.title === "string") clip.title = clip.title.slice(0, 100);
    if (typeof clip.description === "string") clip.description = clip.description.slice(0, 4000);
    clip.updatedAt = new Date().toISOString();
    return clip;
  });

  if (!updated) return fail("Clip not found", 404);
  return json({ clip: updated });
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  await mutateDb((db) => {
    db.clips = db.clips.filter((c) => c.id !== id);
    db.posts = db.posts.filter((p) => p.clipId !== id);
    for (const s of db.sources) s.clipIds = s.clipIds.filter((c) => c !== id);
  });
  return json({ ok: true });
}
