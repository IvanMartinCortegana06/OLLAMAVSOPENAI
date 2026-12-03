import { ENDPOINTS, MISTRAL_MODEL, OPENAI_MODEL } from "@/lib/endpoints"
import type { Debater } from "@/lib/debate"

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string }

// Server only: the API keys never reach the browser
const PROVIDERS: Record<Debater, { url: string; model: string; key?: string; env: string; label: string }> = {
  openai: {
    url: ENDPOINTS.openai.chat,
    model: OPENAI_MODEL,
    key: process.env.OPENAI_API_KEY ?? process.env.openai_api_key,
    env: "OPENAI_API_KEY",
    label: "OpenAI",
  },
  mistral: {
    url: ENDPOINTS.mistral.chat,
    model: MISTRAL_MODEL,
    key: process.env.MISTRAL_API_KEY ?? process.env.mistral_api_key,
    env: "MISTRAL_API_KEY",
    label: "Mistral",
  },
}

export function missingKeys() {
  return Object.values(PROVIDERS)
    .filter((p) => !p.key)
    .map((p) => p.env)
}

export async function chat(provider: Debater, messages: ChatMessage[], signal?: AbortSignal) {
  const p = PROVIDERS[provider]
  let res: Response
  try {
    res = await fetch(p.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.key}` },
      // Both APIs support JSON mode, so the reply always parses into {texto, expresion}
      body: JSON.stringify({ model: p.model, messages, response_format: { type: "json_object" } }),
      signal,
    })
  } catch (err) {
    if (signal?.aborted) throw err
    throw new Error(`No se pudo conectar con ${p.label}`)
  }
  if (!res.ok) throw new Error(`${p.label} respondió ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const data = await res.json()
  return (data.choices[0].message.content as string).trim()
}
