import { env } from "../env";
import type { Account } from "../types";

/**
 * WhatsApp has no public "post to feed" API. ClipForge therefore supports:
 *  1. A guaranteed-working share link (works for every account, opens WhatsApp).
 *  2. Optional WhatsApp Cloud API text message with the video link, which only
 *     works for recipients who opted in.
 */
export function shareUrl(publicUrl: string, caption: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${caption}\n${publicUrl}`)}`;
}

export async function sendCloudMessage(account: Account | null, publicUrl: string, caption: string): Promise<{ externalId: string; externalUrl: string }> {
  const phoneId = env.whatsapp.phoneId;
  const token = env.whatsapp.token;
  const to = account?.meta?.recipient || env.whatsapp.recipient;
  if (!phoneId || !token || !to) {
    throw new Error(
      "WhatsApp Cloud API is not configured (WHATSAPP_PHONE_ID / WHATSAPP_TOKEN / WHATSAPP_RECIPIENT). Use the share link instead.",
    );
  }
  const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { preview_url: true, body: `${caption}\n${publicUrl}`.slice(0, 4000) },
    }),
  });
  const json: any = await res.json();
  if (!res.ok) throw new Error(`WhatsApp send failed: ${json.error?.message || res.status}`);
  return { externalId: String(json.messages?.[0]?.id || "sent"), externalUrl: shareUrl(publicUrl, caption) };
}
