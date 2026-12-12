import { readDb } from "@/lib/db";
import { json } from "@/lib/http";
import { bootstrap } from "@/lib/bootstrap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await bootstrap();
  const url = new URL(request.url);
  const sourceId = url.searchParams.get("sourceId");
  const db = await readDb();
  const clips = db.clips
    .filter((c) => (sourceId ? c.sourceId === sourceId : true))
    .sort((a, b) => b.score - a.score);
  return json({ clips });
}
