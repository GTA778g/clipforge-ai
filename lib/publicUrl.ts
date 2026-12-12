import { env } from "./env";

/**
 * Public URL of a rendered clip. YouTube uploads the bytes directly, but
 * Instagram/Facebook fetch the file from this URL, so it must be reachable
 * from the internet for those two platforms.
 */
export function getPublicClipUrl(clipId: string): string {
  return `${env.publicBaseUrl}/api/media/clips/${clipId}.mp4`;
}

export function isPubliclyReachable(): boolean {
  const base = env.publicBaseUrl;
  if (!base.startsWith("https://")) return false;
  return !/localhost|127\.0\.0\.1|0\.0\.0\.0/.test(base);
}
