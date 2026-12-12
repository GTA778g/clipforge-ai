import { createReadStream, promises as fs } from "node:fs";
import { Readable } from "node:stream";
import { env } from "../env";
import { freshGoogleToken } from "./oauth";
import type { Account } from "../types";

export type UploadInput = {
  account: Account;
  filePath: string;
  title: string;
  description: string;
  hashtags: string[];
  privacy: "public" | "unlisted" | "private";
};

export type UploadResult = { externalId: string; externalUrl?: string };

const API = "https://www.googleapis.com/upload/youtube/v3/videos";

export async function uploadToYouTube(input: UploadInput): Promise<UploadResult> {
  const token = await freshGoogleToken(input.account);
  const stat = await fs.stat(input.filePath);

  const body = {
    snippet: {
      title: input.title.slice(0, 100),
      description: input.description.slice(0, 4900),
      tags: input.hashtags.map((h) => h.replace(/^#/, "")).slice(0, 30),
      categoryId: "22",
    },
    status: {
      privacyStatus: input.privacy,
      selfDeclaredMadeForKids: false,
      madeForKids: false,
    },
  };

  const init = await fetch(`${API}?uploadType=resumable&part=snippet,status`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Length": String(stat.size),
      "X-Upload-Content-Type": "video/mp4",
    },
    body: JSON.stringify(body),
  });

  if (!init.ok) {
    const text = await init.text().catch(() => "");
    throw new Error(`YouTube init failed (${init.status}): ${text.slice(0, 500)}`);
  }
  const location = init.headers.get("location");
  if (!location) throw new Error("YouTube did not return a resumable upload URL");

  const stream = Readable.toWeb(createReadStream(input.filePath)) as ReadableStream;
  const upload = await fetch(location, {
    method: "PUT",
    headers: { "Content-Type": "video/mp4", "Content-Length": String(stat.size) },
    body: stream,
    // @ts-expect-error Node fetch needs duplex for streaming bodies
    duplex: "half",
  });

  if (!upload.ok) {
    const text = await upload.text().catch(() => "");
    throw new Error(`YouTube upload failed (${upload.status}): ${text.slice(0, 500)}`);
  }

  const video: any = await upload.json();
  return {
    externalId: String(video.id),
    externalUrl: `https://www.youtube.com/shorts/${video.id}`,
  };
}

export function connectUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: env.google.clientId,
    redirect_uri: `${env.publicBaseUrl}/api/accounts/youtube/callback`,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly",
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}
