# ClipForge AI

**Ek lambi video daalo → 60 second ke viral 9:16 shorts bahar aao — captions, SEO title, hashtags aur auto-publish ke saath.**

A self-hosted "smart video editor" for YouTube Shorts, Instagram Reels and Facebook Reels.
It watches the whole video, finds the moments worth clipping, cuts them vertically,
captions them word-by-word and publishes them for you.

> Built with Next.js + ffmpeg + yt-dlp + Whisper + any OpenAI-compatible LLM.
> No per-clip credits. Your files stay on your machine.

---

## Contents

- [What it actually does](#what-it-actually-does)
- [Quick start (Docker)](#quick-start-docker)
- [Quick start (manual)](#quick-start-manual)
- [Environment variables](#environment-variables)
- [Connecting platforms](#connecting-platforms)
- [How the AI picks clips](#how-the-ai-picks-clips)
- [API](#api)
- [Project structure](#project-structure)
- [Tuning](#tuning)
- [Honest limitations](#honest-limitations)
- [Roadmap](#roadmap)
- [License](#license)

---

## What it actually does

| Step | What happens |
| --- | --- |
| **Ingest** | Paste a YouTube / Drive / social link (yt-dlp) or drag an MP4/MOV/MKV/WEBM file. |
| **Transcribe** | Audio → text with word-level timestamps (OpenAI Whisper, or free local `faster-whisper`). |
| **Understand** | Every possible 20–60s window is built on sentence boundaries and scored by an LLM for hook strength, self-contained story and emotional pull. |
| **Select** | Overlapping candidates are removed, the top N are kept, and boundaries snap to real word timings. |
| **Reframe** | 1080×1920 output in one of three modes: blurred background, center crop, or face-tracked crop (OpenCV). |
| **Caption** | Word-by-word karaoke `.ass` captions burned in, plus a `.srt` sidecar. |
| **Metadata** | SEO title (≤100 chars), 2-line description, 8–12 hashtags. Editable in the UI. |
| **Publish** | YouTube Shorts, Instagram Reels, Facebook Reels, WhatsApp share link — now or scheduled. Optional auto-publish for every finished clip. |

Everything is async: uploading returns instantly, a background queue does the work,
the studio polls progress.

---

## Quick start (Docker)

The image already contains `ffmpeg`, `yt-dlp`, OpenCV and `faster-whisper`.

```bash
git clone <this-repo> clipforge && cd clipforge
cp .env.example .env
# edit .env — at minimum set an LLM key (or leave empty for heuristic mode)

docker compose up --build
```

Open <http://localhost:3000> and click **Open studio**.

> First build takes a few minutes (Python wheels). Renders are CPU-bound; a 4-core box
> handles a 60s clip in roughly 20–40 seconds.

---

## Quick start (manual)

Requirements: **Node 20.11+**, **ffmpeg/ffprobe**, optionally **yt-dlp**, **python3**.

```bash
npm install
cp .env.example .env.local
npm run dev
```

For link ingestion install yt-dlp:

```bash
# macOS
brew install yt-dlp
# Debian/Ubuntu
sudo apt install yt-dlp        # or: pipx install yt-dlp
```

For **free local transcription** and **face tracking**:

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install faster-whisper opencv-python-headless numpy
export TRANSCRIBE_PROVIDER=local
export PYTHON_PATH=.venv/bin/python
```

---

## Environment variables

Copy `.env.example` → `.env` (Docker) or `.env.local` (dev).

| Variable | Required | What it does |
| --- | --- | --- |
| `PUBLIC_BASE_URL` | For IG/FB | Public URL of the app. Instagram/Facebook download clips from here, so it must be reachable over **HTTPS** (Cloudflare tunnel, ngrok, or a deployed domain). |
| `DATA_DIR` | No | Where uploads/renders/DB live. Default `./data`. |
| `APP_PASSWORD` | No | Locks the studio behind a password. |
| `TOKEN_SECRET` | Recommended | Encrypts stored OAuth tokens (`openssl rand -hex 32`). |
| `LLM_API_KEY` | Recommended | Any OpenAI-compatible key. Without it, the heuristic editor is used. |
| `LLM_BASE_URL` / `LLM_MODEL` | No | Point at OpenAI, OpenRouter, Groq, Ollama, LM Studio… |
| `TRANSCRIBE_PROVIDER` | No | `openai` (default) or `local`. |
| `OPENAI_API_KEY` | If `openai` | Whisper API key. Falls back to `LLM_API_KEY`. |
| `WHISPER_MODEL` | No | Local model size: `tiny`, `base`, `small`, `medium`, `large-v3`. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | YouTube | Google Cloud OAuth client. |
| `META_APP_ID` / `META_APP_SECRET` | IG + FB | Meta app credentials. |
| `WHATSAPP_*` | Optional | Cloud API sending (share links work without it). |

Clip length and clip count can be set per-run in **Settings**, or defaulted with
`CLIP_MIN_SECONDS`, `CLIP_MAX_SECONDS`, `MAX_CLIPS_PER_VIDEO`.

---

## Connecting platforms

### YouTube Shorts

1. [Google Cloud Console](https://console.cloud.google.com/) → new project.
2. **APIs & Services → Library → YouTube Data API v3 → Enable**.
3. **OAuth consent screen** → External → add yourself as a test user.
4. **Credentials → Create credentials → OAuth client ID → Web application**.
5. Authorised redirect URI:
   `https://YOUR-DOMAIN/api/accounts/youtube/callback`
6. Put the client ID/secret in `.env`, restart, then **Connections → YouTube → Connect**.

Scopes used: `youtube.upload`, `youtube.readonly`.

> YouTube API uploads from unverified apps are **private** until Google audits the app.
> That is a Google policy, not a bug. You can still switch visibility manually in YouTube Studio.

### Instagram Reels

Requirements: a **Facebook Page** + an **Instagram Business/Creator** account linked to it.

1. [Meta for Developers](https://developers.facebook.com/apps) → Create app → **Business** type.
2. Add products: **Facebook Login for Business** and **Instagram Graph API**.
3. **Facebook Login → Settings** → Valid OAuth redirect URIs:
   `https://YOUR-DOMAIN/api/accounts/instagram/callback`
   and `https://YOUR-DOMAIN/api/accounts/facebook/callback`
4. Put `META_APP_ID` / `META_APP_SECRET` in `.env`, restart.
5. **Connections → Instagram → Connect** and approve the Page.

ClipForge calls `POST /{ig-user-id}/media` (REELS) → polls processing → `media_publish`.

> `PUBLIC_BASE_URL` must be public HTTPS — Meta's servers fetch the MP4 themselves.

### Facebook Reels

Same Meta app; add `pages_manage_posts` + `pages_read_engagement`.
Connect through **Connections → Facebook**. Clips are posted to the Page via
`POST /{page-id}/videos` (vertical file + description).

### WhatsApp

WhatsApp has **no public API to post to Channels or a feed**. ClipForge gives you:

- a **share link** (`wa.me/...`) with the caption pre-filled — always works;
- optional **Cloud API** text message to opted-in recipients
  (`WHATSAPP_PHONE_ID`, `WHATSAPP_TOKEN`, `WHATSAPP_RECIPIENT`).

---

## How the AI picks clips

1. **Sentence units** — transcript segments are split into sentences (max ~18s each).
2. **Candidate windows** — greedy accumulation from every unit, closing on punctuation
   between `CLIP_MIN_SECONDS` and `CLIP_MAX_SECONDS` (hard cap 60s for Shorts).
3. **Heuristic pass** — speech density, hook words (`secret`, `mistake`, `why`, numbers…),
   questions, exclamations, filler penalty, distance from the ideal ~38s length.
4. **LLM pass** — batches of 10 candidates are scored 0–100 for scroll-stopping power and
   must produce a hook + reason + title. Final score = 35% heuristic + 65% LLM.
5. **Selection** — sorted by score, greedy non-overlapping pick (≤22% overlap), then
   boundaries snap to the nearest word start/end with 0.18s padding.
6. **Metadata** — a second LLM call writes the title/description/hashtags for each winner.

No LLM key? Steps 3, 5 and a deterministic metadata fallback still produce usable clips.

---

## API

All endpoints are same-origin JSON (Streaming upload for files).

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Binary/config status, counts. |
| `GET` | `/api/sources` | List ingest jobs. |
| `POST` | `/api/sources?kind=url` | `{ "url": "https://…" }` |
| `POST` | `/api/sources?kind=upload&filename=x.mp4` | Raw body upload (streamed). |
| `GET/DELETE` | `/api/sources/:id` | Source + its clips / delete everything. |
| `GET` | `/api/clips?sourceId=` | Clip list. |
| `GET/PATCH/DELETE` | `/api/clips/:id` | Read / edit title, caption, hashtags, reframe. |
| `POST` | `/api/clips/:id/render` | Re-render with current settings. |
| `POST` | `/api/clips/:id/publish` | `{ platforms: [...], scheduledAt? }` |
| `GET` | `/api/clips/:id/share` | Caption + WhatsApp/Telegram links. |
| `GET` | `/api/media/clips/:id.mp4` | Range-aware video serving (public). |
| `GET` | `/api/accounts` | Connected accounts + OAuth readiness. |
| `GET` | `/api/accounts/:platform/connect` | Start OAuth. |
| `DELETE` | `/api/accounts/:platform` | Disconnect. |
| `GET/PATCH` | `/api/settings` | Clip/caption/publish settings. |

---

## Project structure

```
app/
  page.tsx                 landing
  studio/page.tsx          studio shell
  api/…                    REST endpoints
  login/                   optional password gate
components/                Studio, ClipCard, SettingsPanel, ConnectPanel
lib/
  pipeline.ts              ingest → transcribe → analyse → render → publish
  analyze.ts               window building + heuristic + LLM scoring
  media.ts                 ffmpeg reframe, ASS captions, thumbnails, srt
  transcribe.ts            OpenAI Whisper (chunked) + local faster-whisper
  metadata.ts              SEO title/description/hashtags
  platforms/               youtube.ts, meta.ts, whatsapp.ts, oauth.ts
  db.ts                    atomic JSON store (data/db.json)
  jobs.ts                  serial background queue
scripts/
  reframe.py               face-tracked crop (streams raw frames to ffmpeg)
  transcribe_local.py      faster-whisper JSON output
```

State lives in `data/` — easy to back up, easy to reset (`rm -rf data`).

---

## Tuning

- **Longer clips?** Settings → Max clip length 60s is the Shorts hard cap.
- **More clips?** increase `MAX_CLIPS_PER_VIDEO` (default 8).
- **Podcast / talking head?** `face` reframe looks best; `blur` is safest for anything else.
- **Music videos, no speech?** clips fall back to evenly sampled sections (no captions).
- **Whole-video uploads bigger than 4 GB?** put a reverse proxy in front or mount `DATA_DIR`
  and drop files into `data/media/<source-id>/source.mp4`.
- **CPU-only Whisper too slow?** use `TRANSCRIBE_PROVIDER=openai` (pennies per video),
  or `WHISPER_MODEL=tiny` locally.

---

## Honest limitations

- **Platform API approvals are the real gate.** YouTube unaudited apps upload as private;
  Instagram needs a Business account + public HTTPS media URL; Meta app review is required
  before other users can connect.
- **WhatsApp cannot be auto-posted** to Channels/status via API. Share link only.
- **Face tracking** is a Haar-cascade heuristic, not a tracking model — it follows the largest
  face and cannot follow two speakers. It falls back to blur if OpenCV is missing.
- **Word timings** from OpenAI Whisper are word-level; local models are usually accurate but
  can drift on music.
- **Single-user by design.** Auth is an optional shared password, not multi-tenant accounts.
- **The queue is in-process.** Restarting the server resumes unfinished sources, but a render
  in flight starts over.

---

## Roadmap

- [ ] B-roll / zoom / speed-ramp effects and auto sound-design
- [ ] Speaker-aware reframing (mediapipe + multi-face)
- [ ] Postgres + S3 storage adapter for multi-user deploys
- [ ] TikTok + X adapters
- [ ] A/B title testing from analytics feedback
- [ ] Hook-first cold-open re-ordering per clip

PRs welcome.

---

## License

MIT — see [LICENSE](./LICENSE).
