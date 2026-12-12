import { env } from "@/lib/env";
import { mutateDb, readDb } from "@/lib/db";
import { json, fail } from "@/lib/http";
import { renderClipJob } from "@/lib/media";
import { enqueue } from "@/lib/jobs";
import { bootstrap } from "@/lib/bootstrap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 600;

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  await bootstrap();
  const { id } = await ctx.params;
  const db = await readDb();
  const clip = db.clips.find((c) => c.id === id);
  if (!clip) return fail("Clip not found", 404);
  const source = db.sources.find((s) => s.id === clip.sourceId);
  if (!source?.filePath) return fail("Source video is missing", 400);

  await mutateDb((d) => {
    const c = d.clips.find((x) => x.id === id);
    if (c) {
      c.status = "rendering";
      c.error = undefined;
    }
  });

  enqueue(`render:${id}`, async () => {
    const settings = (await readDb()).settings;
    try {
      const result = await renderClipJob({
        clip,
        sourcePath: source.filePath!,
        clipsDir: env.clipsDir,
        tmpDir: env.tmpDir,
        burnCaptions: settings.burnCaptions,
        highlight: settings.captionHighlight,
        fontSize: settings.captionFontSize,
      });
      await mutateDb((d) => {
        const c = d.clips.find((x) => x.id === id);
        if (!c) return;
        c.status = "ready";
        c.filePath = result.file;
        c.thumbPath = result.thumb;
        c.updatedAt = new Date().toISOString();
      });
    } catch (err) {
      await mutateDb((d) => {
        const c = d.clips.find((x) => x.id === id);
        if (!c) return;
        c.status = "error";
        c.error = (err as Error).message.slice(0, 800);
      });
    }
  });

  return json({ ok: true, status: "rendering" }, 202);
}
