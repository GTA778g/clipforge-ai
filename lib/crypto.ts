import { createCipheriv, createDecipheriv, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { env } from "./env";

function key(): Buffer | null {
  if (!env.tokenSecret) return null;
  return scryptSync(env.tokenSecret, "clipforge-token", 32);
}

/** Encrypt a token for storage. No-op (with warning) when TOKEN_SECRET is unset. */
export function encryptToken(token: string): string {
  if (!token) return "";
  const k = key();
  if (!k) return token;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", k, iv);
  const enc = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${Buffer.concat([iv, tag, enc]).toString("base64")}`;
}

export function decryptToken(value: string): string {
  if (!value || !value.startsWith("enc:v1:")) return value;
  const k = key();
  if (!k) return value;
  try {
    const raw = Buffer.from(value.slice("enc:v1:".length), "base64");
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const data = raw.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", k, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return value;
  }
}

export function signState(payload: Record<string, unknown>): string {
  const body = Buffer.from(JSON.stringify({ ...payload, ts: Date.now() })).toString("base64url");
  const sig = createHmac("sha256", env.tokenSecret || "clipforge-dev").update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyState(state: string): Record<string, unknown> | null {
  const [body, sig] = state.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", env.tokenSecret || "clipforge-dev").update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (Date.now() - Number(parsed.ts || 0) > 15 * 60 * 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}
