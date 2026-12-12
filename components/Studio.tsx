"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Account, Clip, Post, Settings, Source } from "@/lib/types";
import ClipCard from "./ClipCard";
import SettingsPanel from "./SettingsPanel";
import ConnectPanel from "./ConnectPanel";

type Health = {
  ok: boolean;
  version: string;
  binaries: Record<string, boolean>;
  config: Record<string, unknown>;
  counts: { sources: number; clips: number; accounts: number };
};

type AccountInfo = Pick<Account, "id" | "platform" | "name" | "externalId" | "avatar">;

export default function Studio() {
  const [health, setHealth] = useState<Health | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [clips, setClips] = useState<Clip[]>([]);
  const [accounts, setAccounts] = useState<AccountInfo[]>([]);
  const [configured, setConfigured] = useState<Record<string, boolean>>({});
  const [posts, setPosts] = useState<Post[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [drag, setDrag] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind?: "err" } | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showConnect, setShowConnect] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const notify = (msg: string, kind?: "err") => setToast({ msg, kind });
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  // Health + settings + accounts (slow poll)
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const [h, a, s] = await Promise.all([
          fetch("/api/health").then((r) => r.json()),
          fetch("/api/accounts").then((r) => r.json()),
          fetch("/api/settings").then((r) => r.json()),
        ]);
        if (!alive) return;
        setHealth(h);
        setAccounts(a.accounts || []);
        setConfigured(a.configured || {});
        setPosts(a.posts || []);
        setSettings(s.settings);
      } catch {
        /* server still booting */
      }
    };
    load();
    const id = setInterval(load, 12000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  // Sources (fast poll)
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const data = await fetch("/api/sources").then((r) => r.json());
        if (!alive) return;
        const list: Source[] = data.sources || [];
        setSources(list);
        setSelected((prev) => {
          if (prev && list.some((s) => s.id === prev)) return prev;
          return list[0]?.id || null;
        });
      } catch {
        /* ignore */
      }
    };
    tick();
    const id = setInterval(tick, 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  // Clips of the selected source
  useEffect(() => {
    if (!selected) {
      setClips([]);
      return;
    }
    let alive = true;
    const tick = async () => {
      try {
        const data = await fetch(`/api/sources/${selected}`).then((r) => r.json());
        if (!alive) return;
        if (data.clips) setClips(data.clips);
        if (data.source) {
          setSources((prev) => prev.map((s) => (s.id === data.source.id ? data.source : s)));
        }
      } catch {
        /* ignore */
      }
    };
    tick();
    const id = setInterval(tick, 2500);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [selected]);

  async function uploadFile(file: File) {
    if (file.size < 1024) return notify("That file looks empty", "err");
    setUploadPct(0);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/sources?kind=upload&filename=${encodeURIComponent(file.name)}`);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) setUploadPct(e.loaded / e.total);
    };
    xhr.onload = () => {
      setUploadPct(null);
      if (xhr.status >= 200 && xhr.status < 300) {
        notify("Uploaded — analysing now");
        try {
          const data = JSON.parse(xhr.responseText);
          if (data.source?.id) setSelected(data.source.id);
        } catch {
          /* ignore */
        }
      } else {
        notify(`Upload failed (${xhr.status})`, "err");
      }
    };
    xhr.onerror = () => {
      setUploadPct(null);
      notify("Upload failed — check the server logs", "err");
    };
    xhr.send(file);
  }

  async function submitUrl(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;
    try {
      const res = await fetch("/api/sources?kind=url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not queue the link");
      setUrl("");
      if (data.source?.id) setSelected(data.source.id);
      notify("Link queued — downloading now");
    } catch (err) {
      notify((err as Error).message, "err");
    }
  }

  async function deleteSource(id: string) {
    if (!confirm("Delete this source and all of its clips?")) return;
    await fetch(`/api/sources/${id}`, { method: "DELETE" });
    setSelected(null);
    notify("Deleted");
  }

  const currentSource = useMemo(() => sources.find((s) => s.id === selected) || null, [sources, selected]);
  const binaryMissing = health ? Object.entries(health.binaries).filter(([, ok]) => !ok).map(([k]) => k) : [];

  return (
    <div className="studio">
      <header className="topbar">
        <div className="row" style={{ gap: 14 }}>
          <div className="brand">
            <span className="brand-mark">CF</span>
            <span>ClipForge AI</span>
          </div>
          {health && (
            <div className="row" style={{ gap: 6 }}>
              <span className={`badge ${health.config.llm ? "ok" : "warn"}`}>
                {health.config.llm ? "AI on" : "AI heuristic"}
              </span>
              <span className={`badge ${accounts.length ? "ok" : ""}`}>{accounts.length} connected</span>
            </div>
          )}
        </div>
        <div className="row">
          <button className="btn sm" onClick={() => setShowConnect(true)}>
            Connections
          </button>
          <button className="btn sm" onClick={() => setShowSettings(true)}>
            Settings
          </button>
          <a className="btn sm ghost" href="/">
            Home
          </a>
        </div>
      </header>

      {binaryMissing.length > 0 && (
        <div className="wrap" style={{ paddingTop: 12 }}>
          <div className="notice" style={{ marginTop: 0 }}>
            Missing binaries: <strong>{binaryMissing.join(", ")}</strong>. Start the Docker image
            (<code>docker compose up</code>) or install them locally — clipping cannot run without ffmpeg.
          </div>
        </div>
      )}

      <div className="studio-main">
        <aside className="stack">
          <section className="card panel">
            <h3>New video</h3>
            <div
              className={`dropzone ${drag ? "drag" : ""}`}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void uploadFile(file);
              }}
            >
              <strong>{uploadPct === null ? "Drop a video here" : `Uploading… ${Math.round(uploadPct * 100)}%`}</strong>
              <span>MP4 / MOV / MKV / WEBM — or click to browse</span>
              {uploadPct !== null && (
                <div className="progress">
                  <i style={{ width: `${Math.round(uploadPct * 100)}%` }} />
                </div>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="video/*"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadFile(file);
                e.target.value = "";
              }}
            />

            <form className="url-row" onSubmit={submitUrl}>
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Paste a YouTube / Drive / video link"
              />
              <button className="btn" type="submit">
                Add
              </button>
            </form>
            <p className="tiny muted" style={{ marginTop: 8 }}>
              Links are fetched with yt-dlp. Private / paid content may need a cookies file.
            </p>
          </section>

          <section className="card panel">
            <div className="spread" style={{ marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Jobs</h3>
              <span className="tiny muted">{sources.length} total</span>
            </div>
            <div className="source-list">
              {sources.length === 0 && <p className="small muted">No videos yet.</p>}
              {sources.map((s) => (
                <div
                  key={s.id}
                  className={`source-item ${s.id === selected ? "active" : ""}`}
                  onClick={() => setSelected(s.id)}
                >
                  <div className="spread">
                    <span className="t">{s.title || "Untitled"}</span>
                    <span className={`badge ${s.status === "done" ? "ok" : s.status === "error" ? "err" : ""}`}>
                      {s.status}
                    </span>
                  </div>
                  <div className={`progress ${s.status === "done" ? "done" : ""}`}>
                    <i style={{ width: `${s.progress}%` }} />
                  </div>
                  <div className="spread" style={{ marginTop: 6 }}>
                    <span className="tiny muted">{s.stage}</span>
                    <button
                      className="btn sm ghost danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        void deleteSource(s.id);
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </aside>

        <section>
          <div className="clips-head">
            <div>
              <h2 style={{ fontSize: 22 }}>{currentSource ? currentSource.title : "Your clips"}</h2>
              <p className="small muted">
                {currentSource
                  ? `${currentSource.stage} · ${Math.round(currentSource.durationSec)}s source`
                  : "Upload a video or paste a link to begin"}
              </p>
            </div>
            {currentSource?.status === "error" && (
              <span className="badge err" title={currentSource.error}>
                {currentSource.error?.slice(0, 60)}
              </span>
            )}
          </div>

          {clips.length === 0 ? (
            <div className="card empty">
              <strong>{currentSource ? "Working on it…" : "Nothing forged yet"}</strong>
              <p className="small">
                {currentSource
                  ? "Clips appear here automatically as they finish rendering."
                  : "Drop a file on the left or paste a link. The first clips usually take a few minutes."}
              </p>
            </div>
          ) : (
            <div className="clips-grid">
              {clips.map((clip) => (
                <ClipCard
                  key={clip.id}
                  clip={clip}
                  accounts={accounts}
                  posts={posts.filter((p) => p.clipId === clip.id)}
                  onToast={notify}
                  onChanged={() => {
                    void fetch(`/api/sources/${clip.sourceId}`)
                      .then((r) => r.json())
                      .then((d) => d.clips && setClips(d.clips))
                      .catch(() => undefined);
                  }}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {showSettings && settings && (
        <SettingsPanel
          settings={settings}
          onClose={() => setShowSettings(false)}
          onSaved={(s) => {
            setSettings(s);
            notify("Settings saved — applies to the next render");
          }}
        />
      )}

      {showConnect && (
        <ConnectPanel
          accounts={accounts}
          configured={configured}
          onClose={() => setShowConnect(false)}
          onChanged={() => {
            void fetch("/api/accounts")
              .then((r) => r.json())
              .then((a) => setAccounts(a.accounts || []))
              .catch(() => undefined);
          }}
          onToast={notify}
        />
      )}

      {toast && <div className={`toast ${toast.kind === "err" ? "err" : ""}`}>{toast.msg}</div>}
    </div>
  );
}
