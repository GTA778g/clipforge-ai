import Link from "next/link";

const FEATURES = [
  {
    icon: "✂️",
    title: "Smart moment detection",
    body: "Transcribes the whole video, scores every 20–60s window for hook strength, self-contained story and emotional pull, then keeps only the winners.",
  },
  {
    icon: "📱",
    title: "True 9:16 reframing",
    body: "Blurred-background, center-crop or face-tracked reframe to 1080×1920 — no more stretched or letterboxed shorts.",
  },
  {
    icon: "💬",
    title: "Word-by-word captions",
    body: "Burned-in karaoke captions with your brand colour, plus a .srt sidecar for every clip.",
  },
  {
    icon: "🚀",
    title: "Auto-publish",
    body: "Connect YouTube, Instagram, Facebook and WhatsApp once. Clips go out with SEO title, description and hashtags — now or scheduled.",
  },
  {
    icon: "🔗",
    title: "Link or upload",
    body: "Paste a YouTube / Drive / social link and let yt-dlp fetch it, or drag a file straight from your desktop.",
  },
  {
    icon: "🧠",
    title: "Your model, your rules",
    body: "Any OpenAI-compatible LLM (OpenAI, OpenRouter, Groq, Ollama). No lock-in, no per-clip fees.",
  },
];

const STEPS = [
  { n: 1, h: "Ingest", p: "Upload a file or paste a link. The video is downloaded and probed." },
  { n: 2, h: "Understand", p: "Audio is transcribed with word timestamps, then an LLM ranks every candidate window." },
  { n: 3, h: "Forge", p: "Top moments are cut, reframed to 9:16, captioned and given SEO metadata." },
  { n: 4, h: "Publish", p: "One click (or fully automatic) to every connected platform." },
];

export default function Home() {
  return (
    <main>
      <div className="wrap">
        <nav className="nav">
          <div className="brand">
            <span className="brand-mark">CF</span>
            <span>ClipForge AI</span>
          </div>
          <div className="nav-links">
            <a href="#how">How it works</a>
            <a href="#features">Features</a>
            <a href="#limits">Setup</a>
          </div>
          <Link className="btn primary" href="/studio">
            Open studio →
          </Link>
        </nav>

        <section className="hero">
          <div className="hero-inner">
            <div className="eyebrow">Long video → 60 second shorts</div>
            <h1>
              One video in.
              <br />
              <span className="grad">A week of shorts out.</span>
            </h1>
            <p className="lede">
              ClipForge watches your entire video, finds the moments people actually stop scrolling for,
              cuts them into vertical 9:16 clips under 60 seconds, captions them word-by-word and publishes
              them with SEO titles and hashtags — on autopilot.
            </p>
            <div className="hero-actions">
              <Link className="btn primary" href="/studio">
                Start forging clips
              </Link>
              <a className="btn ghost" href="#how">
                See how it works
              </a>
            </div>
            <div className="logo-strip">
              <span className="pill">YouTube Shorts</span>
              <span className="pill">Instagram Reels</span>
              <span className="pill">Facebook Reels</span>
              <span className="pill">WhatsApp share</span>
              <span className="pill">1080×1920</span>
              <span className="pill">≤ 60s</span>
            </div>
          </div>
        </section>

        <section className="section" id="how">
          <h2>Four steps, zero timeline dragging</h2>
          <p className="sub">
            Everything a short-form editor does manually — watching, choosing, cutting, reframing,
            captioning, writing titles — happens in one background pipeline.
          </p>
          <div className="steps">
            {STEPS.map((s) => (
              <div className="card step" key={s.n}>
                <span className="n">{s.n}</span>
                <h4>{s.h}</h4>
                <p>{s.p}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="section" id="features">
          <h2>What is inside</h2>
          <p className="sub">
            Built as a self-hosted Next.js app. Your videos never leave your machine unless you are
            uploading to a platform you connected.
          </p>
          <div className="grid-3">
            {FEATURES.map((f) => (
              <div className="card feature" key={f.title}>
                <div className="ico">{f.icon}</div>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="section" id="limits">
          <h2>Honest setup notes</h2>
          <p className="sub">
            The app runs standalone, but a few things are decided by the platforms themselves, not by code.
          </p>
          <div className="card notice">
            <strong>YouTube</strong> needs a Google Cloud OAuth client with the YouTube Data API v3 enabled.
            &nbsp;·&nbsp; <strong>Instagram / Facebook</strong> need a Meta app, a Facebook Page and an
            Instagram <em>Business</em> account, plus a public HTTPS URL so Meta can download the clip.
            &nbsp;·&nbsp; <strong>WhatsApp</strong> has no public “post to channel” API — ClipForge gives you a
            one-tap share link, and optionally sends the link through the WhatsApp Cloud API to opted-in numbers.
            &nbsp;·&nbsp; <strong>AI</strong> works best with an OpenAI-compatible key; without one it falls back
            to a heuristic editor.
          </div>
          <div className="hero-actions">
            <Link className="btn primary" href="/studio">
              Open the studio
            </Link>
            <a className="btn ghost" href="https://github.com" target="_blank" rel="noreferrer">
              Read the README
            </a>
          </div>
        </section>

        <footer className="footer">
          <span>ClipForge AI · self-hosted smart video editor</span>
          <span>Next.js · ffmpeg · yt-dlp · Whisper · OpenAI-compatible LLM</span>
        </footer>
      </div>
    </main>
  );
}
