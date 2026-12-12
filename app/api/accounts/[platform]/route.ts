import { mutateDb } from "@/lib/db";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(_request: Request, ctx: { params: Promise<{ platform: string }> }) {
  const { platform } = await ctx.params;
  await mutateDb((db) => {
    const ids = db.accounts.filter((a) => a.platform === platform).map((a) => a.id);
    db.accounts = db.accounts.filter((a) => a.platform !== platform);
    db.posts = db.posts.filter((p) => !ids.includes(p.accountId));
  });
  return json({ ok: true });
}
