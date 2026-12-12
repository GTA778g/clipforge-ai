"use client";

import type { Account, Platform } from "@/lib/types";
import { PLATFORMS, PLATFORM_LABEL } from "@/lib/types";

export default function ConnectPanel({
  accounts,
  configured,
  onClose,
  onChanged,
  onToast,
}: {
  accounts: Pick<Account, "id" | "platform" | "name" | "externalId">[];
  configured: Record<string, boolean>;
  onClose: () => void;
  onChanged: () => void;
  onToast: (msg: string, kind?: "err") => void;
}) {
  async function disconnect(platform: Platform) {
    if (!confirm(`Disconnect ${PLATFORM_LABEL[platform]}?`)) return;
    const res = await fetch(`/api/accounts/${platform}`, { method: "DELETE" });
    if (res.ok) {
      onToast(`Disconnected ${PLATFORM_LABEL[platform]}`);
      onChanged();
    } else onToast("Could not disconnect", "err");
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="spread" style={{ marginBottom: 6 }}>
          <h3 style={{ fontSize: 20 }}>Connections</h3>
          <button className="btn sm ghost" onClick={onClose}>
            ✕
          </button>
        </div>
        <p className="small muted" style={{ marginBottom: 18 }}>
          Connect once, publish forever. Tokens are stored locally (encrypted when TOKEN_SECRET is set).
        </p>

        <div className="stack">
          {PLATFORMS.map((p) => {
            const list = accounts.filter((a) => a.platform === p);
            const isConfigured = configured[p];
            return (
              <div className="card" key={p} style={{ padding: "14px" }}>
                <div className="spread">
                  <div>
                    <strong className="small">{PLATFORM_LABEL[p]}</strong>
                    <p className="tiny muted">
                      {list.length
                        ? list.map((a) => a.name).join(", ")
                        : isConfigured
                          ? "Ready to connect"
                          : p === "whatsapp"
                            ? "Optional Cloud API — share links always work"
                            : "Add API credentials to .env first"}
                    </p>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    {list.length > 0 && (
                      <button className="btn sm danger" onClick={() => disconnect(p)}>
                        Disconnect
                      </button>
                    )}
                    <a
                      className={`btn sm ${isConfigured ? "primary" : ""}`}
                      href={isConfigured ? `/api/accounts/${p}/connect` : "#"}
                      aria-disabled={!isConfigured}
                      style={!isConfigured ? { pointerEvents: "none", opacity: 0.5 } : undefined}
                    >
                      {list.length ? "Reconnect" : "Connect"}
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="notice" style={{ marginTop: 18 }}>
          <strong>Instagram + Facebook</strong> download the rendered clip from your
          <code> PUBLIC_BASE_URL</code>, so it must be a public HTTPS address (a Cloudflare tunnel or a
          deployed domain). Localhost works for YouTube only, because that upload sends the file directly.
        </div>
      </div>
    </div>
  );
}
