import { createReadStream, createWriteStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { env } from "./env";

const MIME: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".mkv": "video/x-matroska",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".ass": "text/plain; charset=utf-8",
  ".srt": "text/plain; charset=utf-8",
  ".json": "application/json",
};

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export function fail(message: string, status = 400): Response {
  return json({ error: message }, status);
}

export function within(dir: string, target: string): boolean {
  const rel = path.relative(dir, target);
  return !!rel && !rel.startsWith("..") && !path.isAbsolute(rel);
}

/** Range-aware static file serving for renders/media. */
export async function serveFile(request: Request, relative: string): Promise<Response> {
  const target = path.resolve(env.dataDir, decodeURIComponent(relative));
  if (!within(env.dataDir, target)) return fail("Forbidden", 403);

  let stat;
  try {
    stat = await fs.stat(target);
  } catch {
    return fail("Not found", 404);
  }
  if (!stat.isFile()) return fail("Not found", 404);

  const type = MIME[path.extname(target).toLowerCase()] || "application/octet-stream";
  const range = request.headers.get("range");

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
      if (start >= stat.size || start > end) {
        return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${stat.size}` } });
      }
      const stream = Readable.toWeb(createReadStream(target, { start, end })) as ReadableStream;
      return new Response(stream, {
        status: 206,
        headers: {
          "Content-Type": type,
          "Content-Length": String(end - start + 1),
          "Content-Range": `bytes ${start}-${end}/${stat.size}`,
          "Accept-Ranges": "bytes",
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }
  }

  const stream = Readable.toWeb(createReadStream(target)) as ReadableStream;
  return new Response(stream, {
    headers: {
      "Content-Type": type,
      "Content-Length": String(stat.size),
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

/** Write a request body stream to disk without buffering it in memory. */
export async function writeBodyToFile(request: Request, dest: string): Promise<number> {
  await fs.mkdir(path.dirname(dest), { recursive: true });
  if (!request.body) throw new Error("Empty upload body");
  const nodeStream = Readable.fromWeb(request.body as any);
  await pipeline(nodeStream, createWriteStream(dest));
  const stat = await fs.stat(dest);
  return stat.size;
}
