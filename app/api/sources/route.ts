import path from "node:path";
import { env } from "@/lib/env";
import { mutateDb, readDb } from "@/lib/db";
import { json, fail, writeBodyToFile } from "@/lib/http";
import { startSource } from "@/lib/pipeline";
import { bootstrap } from "@/lib/bootstrap";
import { unauthorized } from "@/lib/guard";
import { newId, safeFilename } from "@/lib/utils";
import type { Source } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await unauthorized();
  if (denied) return denied;
  await bootstrap();
  const db = await readDb();
  return json({ sources: db.sources.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
}

export async function POST(request: Request) {
  const denied = await unauthorized();
  if (denied) return denied;
  await bootstrap();
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind") || "url";

  if (kind === "url") {
    let body: { url?: string };
    try {
      body = await request.json();
    } catch {
      return fail("Invalid JSON body");
    }
    const link = (body.url || "").trim();
    if (!/^https?:\/\//i.test(link)) return fail("Paste a valid http(s) video link");

    const id = newId("src");
    const now = new Date().toISOString();
    const source: Source = {
      id,
      kind: "url",
      url: link,
      title: "Untitled video",
      durationSec: 0,
      status: "queued",
      progress: 0,
      stage: "Queued",
      clipIds: [],
      createdAt: now,
      updatedAt: now,
    };
    await mutateDb((db) => db.sources.push(source));
    startSource(id);
    return json({ source }, 201);
  }

  if (kind === "upload") {
    const filename = safeFilename(
      request.headers.get("x-filename") || url.searchParams.get("filename") || "video.mp4",
    );
    const id = newId("src");
    const ext = path.extname(filename).toLowerCase() || ".mp4";
    const dest = path.join(env.mediaDir, id, `source${ext}`);

    try {
      const bytes = await writeBodyToFile(request, dest);
      if (bytes < 1024) return fail("Upload is empty or too small");
    } catch (err) {
      return fail(`Upload failed: ${(err as Error).message}`, 500);
    }

    const now = new Date().toISOString();
    const source: Source = {
      id,
      kind: "upload",
      filePath: dest,
      title: filename.replace(/\.[^.]+$/, ""),
      durationSec: 0,
      status: "queued",
      progress: 0,
      stage: "Queued",
      clipIds: [],
      createdAt: now,
      updatedAt: now,
    };
    await mutateDb((db) => db.sources.push(source));
    startSource(id);
    return json({ source }, 201);
  }

  return fail("Unknown kind");
}
