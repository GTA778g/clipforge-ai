import { serveFile } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  return serveFile(request, path.join("/"));
}

export async function HEAD(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const res = await serveFile(request, path.join("/"));
  return new Response(null, { status: res.status, headers: res.headers });
}
