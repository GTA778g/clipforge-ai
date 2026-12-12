import { readDb } from "@/lib/db";
import { json } from "@/lib/http";
import { oauthConfigured } from "@/lib/platforms/oauth";
import { PLATFORMS } from "@/lib/types";
import { bootstrap } from "@/lib/bootstrap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  await bootstrap();
  const db = await readDb();
  const accounts = db.accounts.map((a) => ({
    id: a.id,
    platform: a.platform,
    name: a.name,
    externalId: a.externalId,
    avatar: a.avatar,
    createdAt: a.createdAt,
  }));
  return json({
    accounts,
    configured: Object.fromEntries(PLATFORMS.map((p) => [p, oauthConfigured(p)])),
    posts: db.posts.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50),
  });
}
