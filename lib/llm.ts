import { env } from "./env";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export function llmConfigured(): boolean {
  return Boolean(env.llmApiKey);
}

/** Ask an OpenAI-compatible model for JSON. Returns null when unavailable/invalid. */
export async function chatJson<T>(messages: ChatMessage[], opts: { maxTokens?: number; temperature?: number } = {}): Promise<T | null> {
  if (!env.llmApiKey) return null;
  try {
    const res = await fetch(`${env.llmBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.llmApiKey}`,
      },
      body: JSON.stringify({
        model: env.llmModel,
        messages,
        temperature: opts.temperature ?? 0.4,
        max_tokens: opts.maxTokens ?? 2000,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) {
      console.warn("[llm] request failed", res.status, (await res.text().catch(() => "")).slice(0, 300));
      return null;
    }
    const json: any = await res.json();
    const text: string = json.choices?.[0]?.message?.content || "";
    return parseJsonLoose<T>(text);
  } catch (err) {
    console.warn("[llm] error", (err as Error).message);
    return null;
  }
}

export function parseJsonLoose<T>(text: string): T | null {
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    const match = text.match(/[{[][\s\S]*[}\]]/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]) as T;
    } catch {
      return null;
    }
  }
}
