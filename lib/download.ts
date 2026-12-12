import { promises as fs } from "node:fs";
import path from "node:path";
import { env } from "./env";
import { run } from "./run";
import { probe } from "./media";

export type DownloadResult = {
  file: string;
  title: string;
  duration: number;
  width?: number;
  height?: number;
  uploader?: string;
};

/** Resolve metadata for a URL without downloading. */
export async function inspectUrl(url: string): Promise<{ title: string; duration: number; uploader?: string }> {
  const args = ["-J", "--no-playlist", "--no-warnings"];
  if (process.env.YTDLP_COOKIES) args.push("--cookies", process.env.YTDLP_COOKIES);
  args.push(url);
  const { stdout } = await run(env.ytdlp, args, { timeoutMs: 3 * 60 * 1000 });
  const json = JSON.parse(stdout);
  return {
    title: String(json.title || "Untitled video"),
    duration: Number(json.duration || 0),
    uploader: json.uploader ? String(json.uploader) : undefined,
  };
}

export async function downloadVideo(
  url: string,
  destDir: string,
  onProgress?: (pct: number, line: string) => void,
): Promise<DownloadResult> {
  await fs.mkdir(destDir, { recursive: true });
  const template = path.join(destDir, "source.%(ext)s");

  const args = [
    "-f",
    "bv*[height<=1080][ext=mp4]+ba[ext=m4a]/bv*[height<=1080]+ba/b[height<=1080]/b",
    "--merge-output-format",
    "mp4",
    "--no-playlist",
    "--no-warnings",
    "--newline",
    "-o",
    template,
  ];
  if (process.env.YTDLP_COOKIES) args.push("--cookies", process.env.YTDLP_COOKIES);
  args.push(url);

  await run(env.ytdlp, args, {
    timeoutMs: 2 * 60 * 60 * 1000,
    onStderr: (chunk) => {
      for (const line of chunk.split(/\r?\n/)) {
        const m = line.match(/\[download\]\s+([\d.]+)%/);
        if (m) onProgress?.(Number(m[1]), line.trim());
      }
    },
  });

  const files = await fs.readdir(destDir);
  const file = files
    .filter((f) => f.startsWith("source.") && !f.endsWith(".part"))
    .map((f) => path.join(destDir, f))
    .sort()
    .pop();
  if (!file) throw new Error("yt-dlp finished but no file was produced");

  const info = await probe(file);
  let title = "Untitled video";
  try {
    title = (await inspectUrl(url)).title;
  } catch {
    // metadata is nice-to-have; the download already succeeded
  }

  return {
    file,
    title,
    duration: info.duration,
    width: info.width,
    height: info.height,
  };
}
