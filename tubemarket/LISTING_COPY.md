# TubeMarket Listing — Ready to Paste

> Maine price, category, copy sab decide karke tayyar kar diya hai. Bas TubeMarket par Google se sign-in karke ye paste/upload kar dena.

## Submit URL
https://tubemarket.io/login/?next=/submit/ (Google sign-in required)

---

## 1) Name / Title
**ClipForge AI — Turn Long Videos into Viral Shorts (Self-Hosted)**

## 2) One-line tagline
Turn one long video into ready-to-publish 9:16 Shorts/Reels with word-by-word captions, SEO metadata, and auto-publish — self-hosted, no per-clip credits.

## 3) Price (set this)
**$39 USD** (39 credits, one-time)

**Why $39:** affordable impulse buy for solo creators; reflects real setup/pipeline value (not just raw source); ~70% to you after processing fees per TubeMarket terms. You can raise later.

## 4) Category / Stage
Primary: **Vertical / Shorts**  
Also relevant: **Editing, Captions, Publishing**

## 5) Which AI it needs
- **LLM (recommended):** any OpenAI-compatible API key (OpenAI / OpenRouter / Groq / local Ollama) for highlight picking + SEO title/description/hashtags. (Heuristic fallback works without it.)
- **Transcription:** OpenAI Whisper API key **OR** free local `faster-whisper` (included in Docker image).
- **Auto-publish (optional):** your own Google OAuth (YouTube Data API v3) and/or Meta app (Instagram/Facebook). WhatsApp share-link works with no API.

## 6) Full description (paste)
**ClipForge AI** turns one long video into a batch of ready-to-post 9:16 Shorts/Reels — automatically.

### What it does
- **Ingest:** paste a YouTube/social link (yt-dlp) or upload MP4/MOV/MKV/WEBM.
- **Transcribe:** word-level timestamps via OpenAI Whisper or free local faster-whisper.
- **Find the moments that matter:** scores every 20–60s window for hook, story completeness, and emotional pull (LLM + heuristic), then picks the best non-overlapping clips.
- **Reframe to 9:16:** blurred background, center crop, or face-tracked crop (OpenCV) — 1080×1920.
- **Caption:** burned-in word-by-word karaoke captions (`.ass`) + `.srt` sidecar.
- **SEO metadata:** title (≤100 chars), 2-line description, 8–12 hashtags — editable before publishing.
- **Publish:** YouTube Shorts, Instagram Reels, Facebook Reels, WhatsApp share link — now or scheduled. Optional auto-publish per finished clip.

### Why creators buy this (instead of just cloning the free repo)
- **Creator-ready package:** Docker one-command start, preconfigured `.env.example`, presets, buyer quickstart, demo script.
- **No per-clip credits.** Runs on your own machine/VPS.
- **Privacy-friendly.** Source files stay on your server.
- **Self-hosted & hackable.** Next.js + ffmpeg + yt-dlp; you own the workflow.
- **Clear platform setup notes** (YouTube/Meta/WhatsApp realities, no false promises).

### What's included
- Full ClipForge AI source (Next.js app + pipeline + UI)
- `Dockerfile` + `docker-compose.yml` (ffmpeg, yt-dlp, OpenCV, faster-whisper included)
- `.env.example` with every option documented
- `BUYER_QUICKSTART.md` (5-minute setup)
- `THIRD_PARTY_NOTICES.md` (open-source components & licenses)
- `DEMO_SCRIPT.md` (how to reproduce the demo)

### Requirements
- Docker (recommended) OR Node 20.11+ + ffmpeg + Python 3
- LLM API key for best highlight/SEO quality (recommended)
- Whisper API key OR local faster-whisper (free, included in Docker)
- For auto-publish: your own YouTube/Meta developer credentials; public HTTPS `PUBLIC_BASE_URL` for IG/FB media fetch

### Honest notes (transparent)
- YouTube uploads from unverified Google apps may remain private until Google audits the app (Google policy).
- Instagram/Facebook publishing needs a Business/Creator account + public HTTPS media URL.
- WhatsApp has no public API for posting to Channels; ClipForge provides a share link + optional Cloud API message to opted-in numbers.
- Self-hosted tool (not a hosted SaaS). You bring your own keys.

### Author / license / source
Original author: GTA778g (ClipForge AI). Core project is also published as open-source (MIT) for transparency: https://github.com/GTA778g/clipforge-ai. This listing sells the creator-ready packaged bundle + setup/support docs. Third-party components remain under their own licenses (see `THIRD_PARTY_NOTICES.md`).

## 7) Upload file
Upload: `tubemarket/clipforge-ai-tubemarket-v1.zip` (from this repo) — contains full source + Docker + buyer docs.

## 8) Demo / sample to include in submission notes
- Sample input: any 3–10 min talking-head video you own rights to.
- Sample output: 2-3 vertical 1080x1920 shorts with burned word-by-word captions + .srt + thumbnail + generated title/hashtags.
- Use `DEMO_SCRIPT.md` to record a 45–75s demo.

## 9) Submission checklist (review smooth karne ke liye)
- [x] Original author (yes)
- [x] Install steps included (`BUYER_QUICKSTART.md` + README)
- [x] Dependencies noted (ffmpeg, yt-dlp, python, Node/Docker)
- [x] User-provided API keys noted (LLM/Whisper/Google/Meta)
- [x] Third-party OSS licenses listed (`THIRD_PARTY_NOTICES.md`)
- [x] No secrets/API keys inside package
- [x] No malware / no deepfake / no voice-clone features
- [x] Non-exclusive, keep ownership (agree on form)
