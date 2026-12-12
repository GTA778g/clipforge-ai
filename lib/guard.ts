import { cookies } from "next/headers";
import { AUTH_COOKIE, authToken } from "./auth";
import { env } from "./env";

/**
 * Route-level auth check. Used on routes excluded from middleware (large
 * streaming uploads) because middleware caps request bodies at ~10 MB.
 * Returns a 401 Response when the caller is not allowed in.
 */
export async function unauthorized(): Promise<Response | null> {
  if (!env.appPassword) return null;
  const token = (await cookies()).get(AUTH_COOKIE)?.value;
  if (token) {
    const expected = await authToken(env.appPassword);
    if (token === expected) return null;
  }
  return new Response(JSON.stringify({ error: "Unauthorized" }), {
    status: 401,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
