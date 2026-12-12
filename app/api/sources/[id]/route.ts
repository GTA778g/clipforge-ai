import { promises as fs } from "node:fs";
import path from "node:path";
import { env } from "@/lib/env";
import { mutateDb, readDb } from "@/lib/db";
import { json, fail } from "@/lib/http";
import { unauthorized } from "@/lib/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = await unauthorized();
  if (denied) return denied;
  const { id } = await ctx.params;
  const db = await readDb();
  const source = db.sources.find((s) => s.id === id);
  if (!source) return fail("Source not found", 404);
  const clips = db.clips.filter((c) => c.sourceId === id).sort((a, b) => a.start - b.start);
  return json({ source, clips });
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = await unauthorized();
  if (denied) return denied;
  const { id } = await ctx.params;
  const removed = await mutateDb((db) => {
    const clips = db.clips.filter((c) => c.sourceId === id);
    db.sources = db.sources.filter((s) => s.id !== id);
    db.clips = db.clips.filter((c) => c.sourceId !== id);
    db.posts = db.posts.filter((p) => !clips.some((c) => c.id === p.clipId));
    return clips;
  });

  await fs.rm(path.join(env.mediaDir, id), { recursive: true, force: true }).catch(() => undefined);
  for (const clip of removed) {
    for (const ext of ["mp4", "jpg", "srt"]) {
      await fs.unlink(path.join(env.clipsDir, `${clip.id}.${ext}`)).catch(() => undefined);
    }
  }
  return json({ ok: true });
}
