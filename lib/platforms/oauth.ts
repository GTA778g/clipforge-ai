import { env } from "../env";
import { decryptToken, encryptToken } from "../crypto";
import { mutateDb, readDb } from "../db";
import { newId } from "../utils";
import type { Account, Platform } from "../types";

export function redirectUri(platform: Platform): string {
  return `${env.publicBaseUrl}/api/accounts/${platform}/callback`;
}

export function tokenOf(account: Account): string {
  return decryptToken(account.accessToken);
}

export async function saveAccount(input: Omit<Account, "id" | "createdAt" | "accessToken"> & { accessToken: string }): Promise<Account> {
  const created: Account = {
    ...input,
    id: newId("acc"),
    accessToken: encryptToken(input.accessToken),
    createdAt: new Date().toISOString(),
  };
  await mutateDb((db) => {
    db.accounts = db.accounts.filter(
      (a) => !(a.platform === created.platform && a.externalId === created.externalId),
    );
    db.accounts.push(created);
  });
  return created;
}

export async function findAccount(platform: Platform): Promise<Account | null> {
  const db = await readDb();
  return db.accounts.find((a) => a.platform === platform) || null;
}

export async function updateAccountTokens(id: string, patch: Partial<Account>): Promise<void> {
  await mutateDb((db) => {
    const acc = db.accounts.find((a) => a.id === id);
    if (!acc) return;
    if (patch.accessToken) patch = { ...patch, accessToken: encryptToken(patch.accessToken) };
    Object.assign(acc, patch);
  });
}

export function oauthConfigured(platform: Platform): boolean {
  if (platform === "youtube") return Boolean(env.google.clientId && env.google.clientSecret);
  if (platform === "instagram" || platform === "facebook") return Boolean(env.meta.appId && env.meta.appSecret);
  if (platform === "whatsapp") return Boolean(env.whatsapp.token && env.whatsapp.phoneId);
  return false;
}

export async function refreshGoogleToken(account: Account): Promise<string> {
  if (!account.refreshToken) throw new Error("Google account has no refresh token — reconnect YouTube.");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.google.clientId,
      client_secret: env.google.clientSecret,
      refresh_token: decryptToken(account.refreshToken),
      grant_type: "refresh_token",
    }),
  });
  const json: any = await res.json();
  if (!res.ok || !json.access_token) {
    throw new Error(`Google token refresh failed: ${json.error_description || json.error || res.status}`);
  }
  await updateAccountTokens(account.id, {
    accessToken: json.access_token,
    expiresAt: new Date(Date.now() + Number(json.expires_in || 3600) * 1000).toISOString(),
  });
  return json.access_token;
}

export async function freshGoogleToken(account: Account): Promise<string> {
  if (account.expiresAt && Date.parse(account.expiresAt) - Date.now() < 120_000) {
    return refreshGoogleToken(account);
  }
  return tokenOf(account);
}
