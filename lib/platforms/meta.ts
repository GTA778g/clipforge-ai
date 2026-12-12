import { env } from "../env";
import { tokenOf } from "./oauth";
import type { Account } from "../types";
import type { UploadInput, UploadResult } from "./youtube";

const GRAPH = "https://graph.facebook.com/v21.0";

/* ─────────────────────────── OAuth ─────────────────────────── */

export function connectUrl(platform: "instagram" | "facebook", state: string): string {
  const scope =
    platform === "instagram"
      ? "instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement,business_management"
      : "pages_show_list,pages_read_engagement,pages_manage_posts";
  const params = new URLSearchParams({
    client_id: env.meta.appId,
    redirect_uri: `${env.publicBaseUrl}/api/accounts/${platform}/callback`,
    state,
    response_type: "code",
    scope,
  });
  return `https://www.facebook.com/v21.0/dialog/oauth?${params}`;
}

export async function exchangeCode(platform: "instagram" | "facebook", code: string) {
  const params = new URLSearchParams({
    client_id: env.meta.appId,
    client_secret: env.meta.appSecret,
    redirect_uri: `${env.publicBaseUrl}/api/accounts/${platform}/callback`,
    code,
  });
  const shortRes = await fetch(`${GRAPH}/oauth/access_token?${params}`);
  const shortJson: any = await shortRes.json();
  if (!shortRes.ok || !shortJson.access_token) {
    throw new Error(`Meta code exchange failed: ${shortJson.error?.message || shortRes.status}`);
  }

  const longParams = new URLSearchParams({
    grant_type: "fb_exchange_token",
    client_id: env.meta.appId,
    client_secret: env.meta.appSecret,
    fb_exchange_token: shortJson.access_token,
  });
  const longRes = await fetch(`${GRAPH}/oauth/access_token?${longParams}`);
  const longJson: any = await longRes.json();
  return {
    userToken: (longJson.access_token || shortJson.access_token) as string,
    expiresIn: Number(longJson.expires_in || 0),
  };
}

export async function listPages(userToken: string): Promise<
  { id: string; name: string; accessToken: string; ig?: { id: string; username: string; picture?: string } }[]
> {
  const url =
    `${GRAPH}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username,profile_picture_url}` +
    `&access_token=${encodeURIComponent(userToken)}`;
  const res = await fetch(url);
  const json: any = await res.json();
  if (!res.ok) throw new Error(`Could not list Facebook pages: ${json.error?.message || res.status}`);
  return (json.data || []).map((p: any) => ({
    id: String(p.id),
    name: String(p.name),
    accessToken: String(p.access_token),
    ig: p.instagram_business_account
      ? {
          id: String(p.instagram_business_account.id),
          username: String(p.instagram_business_account.username),
          picture: p.instagram_business_account.profile_picture_url,
        }
      : undefined,
  }));
}

/* ───────────────────────── Instagram ───────────────────────── */

export async function uploadToInstagram(input: UploadInput & { publicUrl: string }): Promise<UploadResult> {
  const token = tokenOf(input.account);
  const igUserId = input.account.meta?.igUserId || input.account.externalId;
  if (!input.publicUrl.startsWith("https://")) {
    throw new Error("Instagram needs a public HTTPS video URL. Set PUBLIC_BASE_URL to a public address.");
  }

  const create = await fetch(`${GRAPH}/${igUserId}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      media_type: "REELS",
      video_url: input.publicUrl,
      caption: input.description.slice(0, 2200),
      share_to_feed: true,
      access_token: token,
    }),
  });
  const created: any = await create.json();
  if (!create.ok || !created.id) {
    throw new Error(`Instagram container failed: ${created.error?.message || create.status}`);
  }

  const containerId = String(created.id);
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 6000));
    const statusRes = await fetch(
      `${GRAPH}/${containerId}?fields=status_code,status&access_token=${encodeURIComponent(token)}`,
    );
    const status: any = await statusRes.json();
    if (status.status_code === "FINISHED") break;
    if (status.status_code === "ERROR") {
      throw new Error(`Instagram processing error: ${status.status || "unknown"}`);
    }
    if (i === 39) throw new Error("Instagram processing timed out");
  }

  const publish = await fetch(`${GRAPH}/${igUserId}/media_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ creation_id: containerId, access_token: token }),
  });
  const published: any = await publish.json();
  if (!publish.ok || !published.id) {
    throw new Error(`Instagram publish failed: ${published.error?.message || publish.status}`);
  }
  return {
    externalId: String(published.id),
    externalUrl: `https://www.instagram.com/reel/${published.id}`,
  };
}

/* ────────────────────────── Facebook ────────────────────────── */

export async function uploadToFacebook(input: UploadInput & { publicUrl: string }): Promise<UploadResult> {
  const token = tokenOf(input.account);
  const pageId = input.account.externalId;
  if (!input.publicUrl.startsWith("https://")) {
    throw new Error("Facebook needs a public HTTPS video URL. Set PUBLIC_BASE_URL to a public address.");
  }

  const res = await fetch(`${GRAPH}/${pageId}/videos`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      file_url: input.publicUrl,
      description: input.description.slice(0, 5000),
      title: input.title.slice(0, 200),
      access_token: token,
    }),
  });
  const json: any = await res.json();
  if (!res.ok || !json.id) {
    throw new Error(`Facebook upload failed: ${json.error?.message || res.status}`);
  }
  return {
    externalId: String(json.id),
    externalUrl: `https://www.facebook.com/watch/?v=${json.id}`,
  };
}
