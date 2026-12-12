import { env } from "@/lib/env";
import { fail } from "@/lib/http";
import { oauthConfigured } from "@/lib/platforms/oauth";
import { connectUrl as youtubeUrl } from "@/lib/platforms/youtube";
import { connectUrl as metaUrl } from "@/lib/platforms/meta";
import { signState } from "@/lib/crypto";
import { PLATFORMS, type Platform } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENV_HINT: Record<string, string> = {
  youtube: "GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET",
  instagram: "META_APP_ID + META_APP_SECRET",
  facebook: "META_APP_ID + META_APP_SECRET",
  whatsapp: "WHATSAPP_PHONE_ID + WHATSAPP_TOKEN",
};

export async function GET(_request: Request, ctx: { params: Promise<{ platform: string }> }) {
  const { platform } = await ctx.params;
  if (!PLATFORMS.includes(platform as Platform)) return fail("Unknown platform", 404);

  if (!oauthConfigured(platform as Platform)) {
    return fail(
      `${platform} is not configured. Add ${ENV_HINT[platform] || "credentials"} to your environment and restart.`,
      400,
    );
  }

  if (platform === "whatsapp") {
    const { saveAccount } = await import("@/lib/platforms/oauth");
    await saveAccount({
      platform: "whatsapp",
      externalId: env.whatsapp.phoneId,
      name: "WhatsApp Cloud",
      accessToken: env.whatsapp.token,
      meta: { recipient: env.whatsapp.recipient },
    });
    return Response.redirect(`${env.publicBaseUrl}/studio?connected=whatsapp`, 302);
  }

  const state = signState({ platform });
  const url = platform === "youtube" ? youtubeUrl(state) : metaUrl(platform as "instagram" | "facebook", state);
  return Response.redirect(url, 302);
}
