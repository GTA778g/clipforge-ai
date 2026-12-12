import { promises as fs } from "node:fs";
import path from "node:path";
import { env, OUTPUT_FPS, OUTPUT_HEIGHT, OUTPUT_WIDTH } from "./env";
import { run } from "./run";
import { clamp, escapeFilterPath, hexToAss } from "./utils";
import type { Clip, ReframeMode, Word } from "./types";

export type ProbeResult = {
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  fps: number;
};

export async function probe(file: string): Promise<ProbeResult> {
  const { stdout } = await run(env.ffprobe, [
    "-v",
    "error",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    file,
  ]);
  const data = JSON.parse(stdout);
  const streams: any[] = data.streams || [];
  const video = streams.find((s) => s.codec_type === "video");
  const audio = streams.find((s) => s.codec_type === "audio");
  const duration = Number(data.format?.duration || video?.duration || 0);
  const [num, den] = String(video?.avg_frame_rate || "30/1").split("/").map(Number);
  return {
    duration,
    width: Number(video?.width || 0),
    height: Number(video?.height || 0),
    hasAudio: Boolean(audio),
    fps: den ? num / den : 30,
  };
}

export async function extractAudio(input: string, output: string): Promise<string> {
  await run(env.ffmpeg, [
    "-y",
    "-i",
    input,
    "-vn",
    "-ac",
    "1",
    "-ar",
    "16000",
    "-c:a",
    "pcm_s16le",
    output,
  ], { timeoutMs: 30 * 60 * 1000 });
  return output;
}

export async function sliceAudio(input: string, start: number, duration: number, output: string): Promise<string> {
  await run(env.ffmpeg, [
    "-y",
    "-ss",
    start.toFixed(3),
    "-t",
    duration.toFixed(3),
    "-i",
    input,
    "-ac",
    "1",
    "-ar",
    "16000",
    "-c:a",
    "pcm_s16le",
    output,
  ], { timeoutMs: 10 * 60 * 1000 });
  return output;
}

/**
 * Stage 1: cut the clip out of the source and reframe it to 1080x1920.
 * `blur`  -> blurred background, full frame visible (safest, looks like CapCut)
 * `center`-> hard center crop
 * `face`  -> OpenCV face-tracked crop, falls back to blur when cv2 is missing
 */
export async function reframeClip(args: {
  source: string;
  start: number;
  duration: number;
  mode: ReframeMode;
  output: string;
}): Promise<{ usedMode: ReframeMode }> {
  const { source, start, duration, output } = args;
  const ss = start.toFixed(3);
  const t = duration.toFixed(3);

  if (args.mode === "face") {
    try {
      await run(
        env.python,
        [
          path.join(process.cwd(), "scripts", "reframe.py"),
          "--input",
          source,
          "--output",
          output,
          "--start",
          ss,
          "--duration",
          t,
          "--width",
          String(OUTPUT_WIDTH),
          "--height",
          String(OUTPUT_HEIGHT),
          "--fps",
          String(OUTPUT_FPS),
          "--mode",
          "face",
        ],
        { timeoutMs: 45 * 60 * 1000 },
      );
      return { usedMode: "face" };
    } catch (err) {
      console.warn("[reframe] face mode failed, falling back to blur:", (err as Error).message);
    }
  }

  const graph =
    args.mode === "center"
      ? `[0:v]scale=${OUTPUT_WIDTH}:${OUTPUT_HEIGHT}:force_original_aspect_ratio=increase,crop=${OUTPUT_WIDTH}:${OUTPUT_HEIGHT},setsar=1,fps=${OUTPUT_FPS}[v]`
      : `[0:v]split=2[bg][fg];` +
        `[bg]scale=540:960:force_original_aspect_ratio=increase,crop=540:960,gblur=sigma=18,eq=brightness=-0.12:saturation=1.05,scale=${OUTPUT_WIDTH}:${OUTPUT_HEIGHT}[bgv];` +
        `[fg]scale=${OUTPUT_WIDTH}:${OUTPUT_HEIGHT}:force_original_aspect_ratio=decrease[fgv];` +
        `[bgv][fgv]overlay=(W-w)/2:(H-h)/2,setsar=1,fps=${OUTPUT_FPS}[v]`;

  await run(
    env.ffmpeg,
    [
      "-y",
      "-ss",
      ss,
      "-t",
      t,
      "-i",
      source,
      "-filter_complex",
      graph,
      "-map",
      "[v]",
      "-map",
      "0:a?",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "160k",
      "-movflags",
      "+faststart",
      "-shortest",
      output,
    ],
    { timeoutMs: 45 * 60 * 1000 },
  );

  return { usedMode: args.mode === "center" ? "center" : "blur" };
}

/** Build an ASS subtitle file with word-by-word karaoke highlighting. */
export function buildAss(words: Word[], opts: { highlight: string; fontSize: number; font?: string; maxWords?: number }): string {
  const font = opts.font || "DejaVu Sans";
  const hi = hexToAss(opts.highlight || "#FFE600");
  const maxWords = opts.maxWords ?? 3;

  const lines: string[] = [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${OUTPUT_WIDTH}`,
    `PlayResY: ${OUTPUT_HEIGHT}`,
    "WrapStyle: 2",
    "ScaledBorderAndShadow: yes",
    "YCbCr Matrix: TV.709",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Cap,${font},${opts.fontSize},&H00FFFFFF,${hi},&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,7,2,2,70,70,420,1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];

  // Group words into short caption lines.
  type Line = { start: number; end: number; words: Word[] };
  const groups: Line[] = [];
  let current: Word[] = [];
  const flush = () => {
    if (!current.length) return;
    groups.push({ start: current[0].start, end: current[current.length - 1].end, words: current });
    current = [];
  };
  for (const w of words) {
    const nextLen = [...current, w].map((x) => x.text).join(" ").length;
    if (current.length >= maxWords || nextLen > 28) flush();
    current.push(w);
  }
  flush();

  for (const g of groups) {
    const text = g.words
      .map((w) => {
        const cs = Math.max(1, Math.round((w.end - w.start) * 100));
        const clean = w.text.replace(/[{}]/g, "").replace(/\r?\n/g, " ").trim();
        return `{\\k${cs}}${clean}`;
      })
      .join(" ");
    const start = Math.max(0, g.start);
    const end = Math.max(start + 0.12, g.end);
    lines.push(`Dialogue: 0,${assTimeLocal(start)},${assTimeLocal(end)},Cap,,0,0,0,,{\\fad(60,60)}${text}`);
  }

  return lines.join("\n") + "\n";
}

function assTimeLocal(sec: number): string {
  const cs = Math.max(0, Math.round(sec * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  const r = cs % 100;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(r).padStart(2, "0")}`;
}

/** Stage 2: burn captions onto the vertical clip. */
export async function burnCaptions(args: {
  input: string;
  assFile: string;
  output: string;
  dir: string;
}): Promise<void> {
  const ass = escapeFilterPath(args.assFile);
  const fonts = escapeFilterPath(path.join(args.dir, "fonts"));
  await run(
    env.ffmpeg,
    [
      "-y",
      "-i",
      args.input,
      "-vf",
      `ass=${ass}:fontsdir=${fonts}`,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "copy",
      "-movflags",
      "+faststart",
      args.output,
    ],
    { timeoutMs: 45 * 60 * 1000 },
  );
}

export async function makeThumbnail(video: string, output: string, atSec = 1.2): Promise<void> {
  await run(env.ffmpeg, [
    "-y",
    "-ss",
    String(clamp(atSec, 0, 3)),
    "-i",
    video,
    "-frames:v",
    "1",
    "-vf",
    `scale=540:-2`,
    "-q:v",
    "3",
    output,
  ], { timeoutMs: 60 * 1000 });
}

export async function makeSrt(words: Word[], output: string): Promise<void> {
  type Line = { start: number; end: number; text: string };
  const lines: Line[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (!cur.length) return;
    lines.push({ start: cur[0].start, end: cur[cur.length - 1].end, text: cur.map((w) => w.text).join(" ") });
    cur = [];
  };
  for (const w of words) {
    if (cur.length >= 6 || [...cur, w].map((x) => x.text).join(" ").length > 42) flush();
    cur.push(w);
  }
  flush();
  const body = lines
    .map((l, i) => `${i + 1}\n${srtTimeLocal(l.start)} --> ${srtTimeLocal(l.end)}\n${l.text}\n`)
    .join("\n");
  await fs.writeFile(output, body, "utf8");
}

function srtTimeLocal(sec: number): string {
  const ms = Math.round(Math.max(0, sec) * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(r).padStart(3, "0")}`;
}

export type RenderArgs = {
  clip: Clip;
  sourcePath: string;
  clipsDir: string;
  tmpDir: string;
  burnCaptions: boolean;
  highlight: string;
  fontSize: number;
};

export async function renderClipJob(args: RenderArgs): Promise<{ file: string; thumb: string }> {
  const { clip, sourcePath, clipsDir, tmpDir } = args;
  await fs.mkdir(clipsDir, { recursive: true });
  await fs.mkdir(tmpDir, { recursive: true });
  await fs.mkdir(path.join(tmpDir, "fonts"), { recursive: true });

  const vertical = path.join(tmpDir, `${clip.id}-v.mp4`);
  const finalFile = path.join(clipsDir, `${clip.id}.mp4`);
  const thumb = path.join(clipsDir, `${clip.id}.jpg`);

  await reframeClip({
    source: sourcePath,
    start: clip.start,
    duration: clip.duration,
    mode: clip.reframe,
    output: vertical,
  });

  if (args.burnCaptions && clip.words.length > 0) {
    const ass = path.join(tmpDir, `${clip.id}.ass`);
    const assBody = buildAss(clip.words, { highlight: args.highlight, fontSize: args.fontSize });
    await fs.writeFile(ass, assBody, "utf8");
    await burnCaptions({ input: vertical, assFile: ass, output: finalFile, dir: tmpDir });
    await fs.unlink(vertical).catch(() => undefined);
  } else {
    await fs.rename(vertical, finalFile);
  }

  await makeSrt(clip.words, path.join(clipsDir, `${clip.id}.srt`)).catch(() => undefined);
  await makeThumbnail(finalFile, thumb).catch(() => undefined);
  return { file: finalFile, thumb };
}
