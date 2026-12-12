import { getPublicClipUrl } from "../publicUrl";
import { tokenOf } from "./oauth";
import { uploadToFacebook, uploadToInstagram } from "./meta";
import { uploadToYouTube } from "./youtube";
import { sendCloudMessage } from "./whatsapp";
import type { Account, Platform } from "../types";

export type PublishResult = { externalId: string; externalUrl?: string };

export function publicUrlForClip(clipId: string): string {
  return getPublicClipUrl(clipId);
}

export async function publishClip(input: {
  platform: Platform;
  account: Account;
  filePath: string;
  clipId: string;
  title: string;
  caption: string;
  hashtags: string[];
  privacy: "public" | "unlisted" | "private";
}): Promise<PublishResult> {
  const publicUrl = publicUrlForClip(input.clipId);
  const base = {
    account: input.account,
    filePath: input.filePath,
    title: input.title,
    description: input.caption,
    hashtags: input.hashtags,
    privacy: input.privacy,
    publicUrl,
  };

  switch (input.platform) {
    case "youtube":
      return uploadToYouTube(base);
    case "instagram":
      return uploadToInstagram(base);
    case "facebook":
      return uploadToFacebook(base);
    case "whatsapp":
      return sendCloudMessage(input.account, publicUrl, input.caption);
    default:
      throw new Error(`Unsupported platform: ${input.platform}`);
  }
}

export { tokenOf };
