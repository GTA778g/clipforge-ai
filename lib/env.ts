import path from "node:path";

function num(v: string | undefined, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

const dataDir = path.resolve(process.env.DATA_DIR || "./data");

export const env = {
  dataDir,
  mediaDir: path.join(dataDir, "media"),
  clipsDir: path.join(dataDir, "clips"),
  tmpDir: path.join(dataDir, "tmp"),

  publicBaseUrl: (process.env.PUBLIC_BASE_URL || "http://localhost:3000").replace(/\/$/, ""),
  appPassword: process.env.APP_PASSWORD || "",
  tokenSecret: process.env.TOKEN_SECRET || "",

  llmApiKey: process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || "",
  llmBaseUrl: (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, ""),
  llmModel: process.env.LLM_MODEL || "gpt-4o-mini",

  transcribeProvider: (process.env.TRANSCRIBE_PROVIDER || "openai") as "openai" | "local",
  openaiApiKey: process.env.OPENAI_API_KEY || process.env.LLM_API_KEY || "",
  whisperModel: process.env.WHISPER_MODEL || "small",

  clipMinSeconds: num(process.env.CLIP_MIN_SECONDS, 20),
  clipMaxSeconds: Math.min(num(process.env.CLIP_MAX_SECONDS, 60), 60),
  maxClipsPerVideo: num(process.env.MAX_CLIPS_PER_VIDEO, 8),

  ffmpeg: process.env.FFMPEG_PATH || "ffmpeg",
  ffprobe: process.env.FFPROBE_PATH || "ffprobe",
  ytdlp: process.env.YTDLP_PATH || "yt-dlp",
  python: process.env.PYTHON_PATH || "python3",

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  },
  meta: {
    appId: process.env.META_APP_ID || "",
    appSecret: process.env.META_APP_SECRET || "",
  },
  whatsapp: {
    phoneId: process.env.WHATSAPP_PHONE_ID || "",
    token: process.env.WHATSAPP_TOKEN || "",
    recipient: process.env.WHATSAPP_RECIPIENT || "",
  },
};

export const OUTPUT_WIDTH = 1080;
export const OUTPUT_HEIGHT = 1920;
export const OUTPUT_FPS = 30;
