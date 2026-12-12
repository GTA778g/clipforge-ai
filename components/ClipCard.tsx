"use client";

import { useEffect, useState } from "react";
import type { Account, Clip, Platform, Post } from "@/lib/types";
import { PLATFORM_LABEL, PLATFORMS } from "@/lib/types";

type Props = {
  clip: Clip;
  accounts: Pick<Account, "id" | "platform" | "name">[];
  posts: Post[];
  onToast: (msg: string, kind?: "err") => void;
  onChanged: () => void;
};

function clock(sec: number): string {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export default function ClipCard({ clip, accounts, posts, onToast, onChanged }: Props) {
  const [title, setTitle] = useState(clip.title);
  const [description, setDescription] = useState(clip.description);
  const [tags, setTags] = useState(clip.hashtags.join(" "));
  const [showPublish, setShowPublish] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [picked, setPicked] = useState<Platform[]>([]);
  const [scheduledAt, setScheduledAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [share, setShare] = useState<{ caption: string; whatsapp: string; publicUrl: string; telegram: string } | null>(null);

  useEffect(() => {
    setTitle(clip.title);
    setDescription(clip.description);
    setTags(clip.hashtags.join(" "));
  }, [clip.id, clip.title, clip.description, clip.hashtags]);

  const ready = clip.status === "ready";

  async function save(patch: Record<string, unknown>) {
    const res = await fetch(`/api/clips/${clip.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) onToast("Could not save changes", "err");
    else onChanged();
  }

  async function rerender() {
    setBusy(true);
    try {
      const res = await fetch(`/api/clips/${clip.id}/render`, { method: "POST" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Render failed");
      onToast("Re-rendering with current settings");
      onChanged();
    } catch (err) {
      onToast((err as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    if (!picked.length) return onToast("Pick at least one platform", "err");
    setBusy(true);
    try {
      const res = await fetch(`/api/clips/${clip.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platforms: picked,
          scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Publish failed");

      const results = data.results || {};
      const problems = Object.entries(results)
        .filter(([, r]: any) => !r.ok)
        .map(([p, r]: any) => `${PLATFORM_LABEL[p as Platform]}: ${r.error || "not connected"}`);
      const okCount = Object.values(results).filter((r: any) => r.ok).length;
      setShowPublish(false);
      if (okCount) onToast(scheduledAt ? `Scheduled on ${okCount} platform(s)` : `Publishing to ${okCount} platform(s)`);
      if (problems.length) onToast(problems.join(" · "), "err");
      onChanged();
    } catch (err) {
      onToast((err as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function openShare() {
    setBusy(true);
    try {
      const data = await fetch(`/api/clips/${clip.id}/share`).then((r) => r.json());
      setShare(data);
      setShowShare(true);
      await navigator.clipboard?.writeText(data.caption).catch(() => undefined);
      onToast("Caption copied to clipboard");
    } catch {
      onToast("Could not build share links", "err");
    } finally {
      setBusy(false);
    }
  }

  const connected = new Set(accounts.map((a) => a.platform));

  return (
    <article className="card clip">
      <div className="thumb">
        {ready ? (
          <video
            key={clip.updatedAt}
            src={`/api/media/clips/${clip.id}.mp4?v=${encodeURIComponent(clip.updatedAt)}`}
            poster={`/api/media/clips/${clip.id}.jpg?v=${encodeURIComponent(clip.updatedAt)}`}
            controls
            preload="metadata"
            playsInline
          />
        ) : (
          <div className="empty" style={{ padding: 26 }}>
            <span className="spinner" />
            <p className="small muted" style={{ marginTop: 12 }}>
              {clip.status === "error" ? "Render failed" : "Rendering…"}
            </p>
          </div>
        )}
        <span className={`score ${clip.score >= 70 ? "hot" : ""}`}>{clip.score}</span>
      </div>

      <div className="body">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => title !== clip.title && save({ title })}
          aria-label="Clip title"
          style={{ fontWeight: 700, fontSize: 13.5 }}
        />

        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onBlur={() => description !== clip.description && save({ description })}
          aria-label="Caption"
          placeholder="Caption / description"
        />

        <input
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          onBlur={() => tags !== clip.hashtags.join(" ") && save({ hashtags: tags })}
          aria-label="Hashtags"
          style={{ fontSize: 12 }}
        />

        <div className="tags">
          {clip.hashtags.slice(0, 8).map((t) => (
            <span className="tag" key={t}>
              {t}
            </span>
          ))}
        </div>

        <div className="row tiny muted" style={{ justifyContent: "space-between" }}>
          <span>
            {clock(clip.start)} → {clock(clip.end)} · {Math.round(clip.duration)}s
          </span>
          <span>{clip.reframe}</span>
        </div>

        {clip.status === "error" && (
          <p className="error tiny" title={clip.error}>
            {clip.error?.slice(0, 120)}
          </p>
        )}

        {posts.length > 0 && (
          <div className="row wrap" style={{ gap: 5 }}>
            {posts.map((p) => (
              <span key={p.id} className={`badge ${p.status === "published" ? "ok" : p.status === "error" ? "err" : "warn"}`}>
                {p.externalUrl ? (
                  <a href={p.externalUrl} target="_blank" rel="noreferrer">
                    {PLATFORM_LABEL[p.platform]} ↗
                  </a>
                ) : (
                  `${PLATFORM_LABEL[p.platform]}: ${p.status}`
                )}
              </span>
            ))}
          </div>
        )}

        <div className="clip-actions">
          <button className="btn sm primary" disabled={!ready || busy} onClick={() => setShowPublish(true)}>
            Publish
          </button>
          <button className="btn sm" disabled={busy} onClick={rerender}>
            Re-render
          </button>
          <button className="btn sm ghost" disabled={busy} onClick={openShare}>
            Share
          </button>
          {ready && (
            <a
              className="btn sm ghost"
              href={`/api/media/clips/${clip.id}.mp4`}
              download={`${clip.title.replace(/[^\w -]+/g, "") || "clip"}.mp4`}
            >
              Download
            </a>
          )}
        </div>
      </div>

      {showPublish && (
        <div className="modal-backdrop" onClick={() => setShowPublish(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="spread" style={{ marginBottom: 14 }}>
              <h3 style={{ fontSize: 18 }}>Publish clip</h3>
              <button className="btn sm ghost" onClick={() => setShowPublish(false)}>
                ✕
              </button>
            </div>
            <p className="small muted" style={{ marginBottom: 14 }}>
              {clip.title}
            </p>

            <div className="stack">
              {PLATFORMS.map((p) => {
                const isConnected = connected.has(p);
                const on = picked.includes(p);
                return (
                  <label
                    key={p}
                    className="card"
                    style={{
                      padding: "12px 14px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      cursor: isConnected ? "pointer" : "not-allowed",
                      opacity: isConnected ? 1 : 0.55,
                    }}
                  >
                    <span className="row" style={{ gap: 10 }}>
                      <input
                        type="checkbox"
                        style={{ width: 18, height: 18 }}
                        checked={on}
                        disabled={!isConnected}
                        onChange={() =>
                          setPicked((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]))
                        }
                      />
                      <span>{PLATFORM_LABEL[p]}</span>
                    </span>
                    <span className={`badge ${isConnected ? "ok" : ""}`}>
                      {isConnected ? "connected" : p === "whatsapp" ? "share link" : "not connected"}
                    </span>
                  </label>
                );
              })}
            </div>

            <div style={{ marginTop: 16 }}>
              <label className="tiny muted">Schedule (optional)</label>
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                style={{ marginTop: 6 }}
              />
            </div>

            <div className="row" style={{ marginTop: 18, justifyContent: "flex-end" }}>
              <button className="btn ghost" onClick={() => setShowPublish(false)}>
                Cancel
              </button>
              <button className="btn primary" onClick={publish} disabled={busy || !picked.length}>
                {busy ? "Working…" : scheduledAt ? "Schedule" : "Publish now"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showShare && share && (
        <div className="modal-backdrop" onClick={() => setShowShare(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="spread" style={{ marginBottom: 14 }}>
              <h3 style={{ fontSize: 18 }}>Share anywhere</h3>
              <button className="btn sm ghost" onClick={() => setShowShare(false)}>
                ✕
              </button>
            </div>
            <textarea readOnly value={share.caption} style={{ minHeight: 110 }} />
            <div className="row wrap" style={{ marginTop: 14 }}>
              <a className="btn sm" href={share.whatsapp} target="_blank" rel="noreferrer">
                WhatsApp
              </a>
              <a className="btn sm" href={share.telegram} target="_blank" rel="noreferrer">
                Telegram
              </a>
              <button
                className="btn sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(share.publicUrl);
                  onToast("Video URL copied");
                }}
              >
                Copy video URL
              </button>
            </div>
            <p className="tiny muted" style={{ marginTop: 12, wordBreak: "break-all" }}>
              {share.publicUrl}
            </p>
          </div>
        </div>
      )}
    </article>
  );
}
