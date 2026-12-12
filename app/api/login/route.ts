import { env } from "@/lib/env";
import { AUTH_COOKIE, authToken } from "@/lib/auth";
import { json, fail } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!env.appPassword) return json({ ok: true });
  let body: { password?: string };
  try {
    body = await request.json();
  } catch {
    return fail("Invalid JSON");
  }
  if ((body.password || "") !== env.appPassword) return fail("Wrong password", 401);

  const token = await authToken(env.appPassword);
  const res = json({ ok: true });
  res.headers.append(
    "Set-Cookie",
    `${AUTH_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}` +
      (env.publicBaseUrl.startsWith("https://") ? "; Secure" : ""),
  );
  return res;
}
