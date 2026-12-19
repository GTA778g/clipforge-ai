# ClipForge AI — Buyer Quickstart (5 minutes)

## What you got
A self-hosted app that turns one long video into ready-to-publish 9:16 Shorts/Reels (captions + SEO + optional auto-publish).

## Fastest start (Docker)
1. Install Docker Desktop.
2. Unzip this package and open a terminal in the folder.
3. Copy env: `cp .env.example .env`
4. Edit `.env` and set at least:
   - `LLM_API_KEY=...` (OpenAI/OpenRouter/Groq key) — recommended
   - `OPENAI_API_KEY=...` (for Whisper transcription) OR set `TRANSCRIBE_PROVIDER=local`
   - `TOKEN_SECRET=` run `openssl rand -hex 32` and paste the value
5. Run: `docker compose up --build`
6. Open http://localhost:3000 → **Open studio** → upload a video or paste a link.

## Manual start (without Docker)
Requires Node 20.11+, ffmpeg, python3.
```bash
npm install
cp .env.example .env.local   # fill keys
npm run dev
```
Optional (free local transcription + face tracking):
```bash
python3 -m venv .venv && source .venv/bin/activate
pip install faster-whisper opencv-python-headless numpy
export TRANSCRIBE_PROVIDER=local
```

## Make a clip (first run)
1. Studio → paste a YouTube link or upload a video file.
2. Wait for: transcribing → analyzing → rendering.
3. Review clips: edit title/description/hashtags, pick reframe mode (blur/center/face).
4. Download MP4/SRT, or connect a platform and Publish.

## Auto-publish setup (optional)
- **YouTube:** Google Cloud project → enable YouTube Data API v3 → OAuth Web client → redirect `https://YOUR-DOMAIN/api/accounts/youtube/callback` → set GOOGLE_CLIENT_ID/SECRET.
- **Instagram/Facebook:** Meta app + FB Page + IG Business account linked to Page. Redirects:
  - `https://YOUR-DOMAIN/api/accounts/instagram/callback`
  - `https://YOUR-DOMAIN/api/accounts/facebook/callback`
  Set META_APP_ID/SECRET. IG/FB need a **public HTTPS** `PUBLIC_BASE_URL`.
- **WhatsApp:** Share link works out of the box. Cloud API optional (WHATSAPP_* env vars).

## Important honest notes
- YouTube uploads from unverified apps may stay "private" until Google audits your app (Google policy).
- IG/FB can only fetch media from a public HTTPS URL.
- WhatsApp has no public API for posting to Channels; share-link is provided.
- You bring your own API keys/accounts. No per-clip fees from ClipForge.

## Support
GitHub (source & issues): https://github.com/GTA778g/clipforge-ai
