import { env } from "@/lib/env";
import { verifyState } from "@/lib/crypto";
import { saveAccount } from "@/lib/platforms/oauth";
import { exchangeCode, listPages } from "@/lib/platforms/meta";
import { PLATFORMS, type Platform } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function back(params: Record<string, string>): Response {
  const url = new URL("/studio", env.publicBaseUrl);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return Response.redirect(url, 302);
}

export async function GET(request: Request, ctx: { params: Promise<{ platform: string }> }) {
  const { platform } = await ctx.params;
  const url = new URL(request.url);
  const error = url.searchParams.get("error_description") || url.searchParams.get("error");
  if (error) return back({ error: error.slice(0, 200) });
  if (!PLATFORMS.includes(platform as Platform)) return back({ error: "Unknown platform" });

  const code = url.searchParams.get("code");
  const state = verifyState(url.searchParams.get("state") || "");
  if (!code || !state) return back({ error: "OAuth state expired — try connecting again" });

  try {
    if (platform === "youtube") {
      const res = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: env.google.clientId,
          client_secret: env.google.clientSecret,
          redirect_uri: `${env.publicBaseUrl}/api/accounts/youtube/callback`,
          grant_type: "authorization_code",
        }),
      });
      const tok: any = await res.json();
      if (!res.ok || !tok.access_token) {
        throw new Error(tok.error_description || tok.error || `token exchange ${res.status}`);
      }

      const channelRes = await fetch(
        "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
        { headers: { Authorization: `Bearer ${tok.access_token}` } },
      );
      const channelJson: any = await channelRes.json();
      const channel = channelJson.items?.[0];
      if (!channel) throw new Error("No YouTube channel found on this Google account");

      await saveAccount({
        platform: "youtube",
        externalId: channel.id,
        name: channel.snippet?.title || "YouTube channel",
        avatar: channel.snippet?.thumbnails?.default?.url,
        accessToken: tok.access_token,
        refreshToken: tok.refresh_token,
        expiresAt: new Date(Date.now() + Number(tok.expires_in || 3600) * 1000).toISOString(),
      });
      return back({ connected: "youtube" });
    }

    if (platform === "instagram" || platform === "facebook") {
      const { userToken } = await exchangeCode(platform, code);
      const pages = await listPages(userToken);
      if (!pages.length) throw new Error("No Facebook Pages found on this account");

      let saved = 0;
      for (const page of pages) {
        if (platform === "instagram") {
          if (!page.ig) continue;
          await saveAccount({
            platform: "instagram",
            externalId: page.ig.id,
            name: `@${page.ig.username}`,
            avatar: page.ig.picture,
            accessToken: page.accessToken,
            meta: { igUserId: page.ig.id, pageId: page.id },
          });
          saved++;
        } else {
          await saveAccount({
            platform: "facebook",
            externalId: page.id,
            name: page.name,
            accessToken: page.accessToken,
            meta: { pageId: page.id },
          });
          saved++;
        }
      }
      if (!saved) {
        throw new Error(
          platform === "instagram"
            ? "No Instagram Business account linked to your Pages"
            : "No Pages available",
        );
      }
      return back({ connected: platform });
    }

    return back({ error: "Unsupported platform" });
  } catch (err) {
    return back({ error: (err as Error).message.slice(0, 240) });
  }
}
