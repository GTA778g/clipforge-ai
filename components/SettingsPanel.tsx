"use client";

import { useState } from "react";
import type { Settings } from "@/lib/types";
import { PLATFORMS, PLATFORM_LABEL } from "@/lib/types";

export default function SettingsPanel({
  settings,
  onClose,
  onSaved,
}: {
  settings: Settings;
  onClose: () => void;
  onSaved: (s: Settings) => void;
}) {
  const [s, setS] = useState<Settings>(settings);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setS((prev) => ({ ...prev, [key]: value }));

  async function save() {
    setBusy(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(s),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      onSaved(data.settings);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="spread" style={{ marginBottom: 18 }}>
          <h3 style={{ fontSize: 20 }}>Clip settings</h3>
          <button className="btn sm ghost" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="stack">
          <div className="row">
            <div className="grow">
              <label className="tiny muted">Min clip length (s)</label>
              <input
                type="number"
                min={8}
                max={55}
                value={s.clipMinSeconds}
                onChange={(e) => set("clipMinSeconds", Number(e.target.value))}
              />
            </div>
            <div className="grow">
              <label className="tiny muted">Max clip length (s)</label>
              <input
                type="number"
                min={15}
                max={60}
                value={s.clipMaxSeconds}
                onChange={(e) => set("clipMaxSeconds", Number(e.target.value))}
              />
            </div>
            <div className="grow">
              <label className="tiny muted">Max clips</label>
              <input
                type="number"
                min={1}
                max={30}
                value={s.maxClipsPerVideo}
                onChange={(e) => set("maxClipsPerVideo", Number(e.target.value))}
              />
            </div>
          </div>

          <div>
            <label className="tiny muted">Reframe style</label>
            <select value={s.reframe} onChange={(e) => set("reframe", e.target.value as Settings["reframe"])}>
              <option value="blur">Blurred background (safest)</option>
              <option value="center">Center crop</option>
              <option value="face">Face tracking (needs OpenCV)</option>
            </select>
          </div>

          <div className="toggle-row">
            <div>
              <strong className="small">Burn captions</strong>
              <p className="tiny muted">Word-by-word karaoke captions on the video</p>
            </div>
            <button
              className={`toggle ${s.burnCaptions ? "on" : ""}`}
              onClick={() => set("burnCaptions", !s.burnCaptions)}
              aria-label="Toggle captions"
            />
          </div>

          <div className="row">
            <div className="grow">
              <label className="tiny muted">Caption highlight</label>
              <input
                type="color"
                value={s.captionHighlight}
                onChange={(e) => set("captionHighlight", e.target.value)}
                style={{ height: 42, padding: 4 }}
              />
            </div>
            <div className="grow">
              <label className="tiny muted">Font size</label>
              <input
                type="number"
                min={32}
                max={120}
                value={s.captionFontSize}
                onChange={(e) => set("captionFontSize", Number(e.target.value))}
              />
            </div>
          </div>

          <div className="toggle-row">
            <div>
              <strong className="small">Append hashtags to caption</strong>
              <p className="tiny muted">Instagram / Facebook / YouTube descriptions</p>
            </div>
            <button
              className={`toggle ${s.addHashtags ? "on" : ""}`}
              onClick={() => set("addHashtags", !s.addHashtags)}
              aria-label="Toggle hashtags"
            />
          </div>

          <div>
            <label className="tiny muted">Default call-to-action</label>
            <input value={s.cta} onChange={(e) => set("cta", e.target.value)} placeholder="Follow for more →" />
          </div>

          <div>
            <label className="tiny muted">YouTube privacy</label>
            <select value={s.privacy} onChange={(e) => set("privacy", e.target.value as Settings["privacy"])}>
              <option value="public">Public</option>
              <option value="unlisted">Unlisted</option>
              <option value="private">Private</option>
            </select>
          </div>

          <div>
            <label className="tiny muted">Auto-publish every finished clip</label>
            <div className="stack" style={{ gap: 6, marginTop: 8 }}>
              {PLATFORMS.filter((p) => p !== "whatsapp").map((p) => (
                <div className="toggle-row" key={p} style={{ padding: "6px 0" }}>
                  <span className="small">{PLATFORM_LABEL[p]}</span>
                  <button
                    className={`toggle ${s.autoPublish[p] ? "on" : ""}`}
                    onClick={() => set("autoPublish", { ...s.autoPublish, [p]: !s.autoPublish[p] })}
                    aria-label={`Auto publish ${p}`}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="row" style={{ marginTop: 20, justifyContent: "flex-end" }}>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={save} disabled={busy}>
            {busy ? "Saving…" : "Save settings"}
          </button>
        </div>
      </div>
    </div>
  );
}
