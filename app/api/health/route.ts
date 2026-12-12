import { env } from "@/lib/env";
import { readDb } from "@/lib/db";
import { commandAvailable } from "@/lib/run";
import { json } from "@/lib/http";
import { isPubliclyReachable } from "@/lib/publicUrl";
import { bootstrap } from "@/lib/bootstrap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let cached: Record<string, boolean> | null = null;

export async function GET() {
  await bootstrap();
  if (!cached) {
    const [ffmpeg, ffprobe, ytdlp, python] = await Promise.all([
      commandAvailable(env.ffmpeg),
      commandAvailable(env.ffprobe),
      commandAvailable(env.ytdlp),
      commandAvailable(env.python),
    ]);
    cached = { ffmpeg, ffprobe, ytdlp, python };
  }

  const db = await readDb();
  return json({
    ok: true,
    version: "0.1.0",
    binaries: cached,
    config: {
      llm: Boolean(env.llmApiKey),
      transcription: env.transcribeProvider,
      openaiTranscription: Boolean(env.openaiApiKey),
      google: Boolean(env.google.clientId && env.google.clientSecret),
      meta: Boolean(env.meta.appId && env.meta.appSecret),
      whatsapp: Boolean(env.whatsapp.token && env.whatsapp.phoneId),
      publicBaseUrl: env.publicBaseUrl,
      publicReachable: isPubliclyReachable(),
      passwordProtected: Boolean(env.appPassword),
    },
    counts: {
      sources: db.sources.length,
      clips: db.clips.length,
      accounts: db.accounts.length,
    },
  });
}
