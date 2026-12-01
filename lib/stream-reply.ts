import { ENDPOINTS } from "@/lib/endpoints"
import { ABASCAL_PROMPT } from "@/lib/personality"

export type Message = { role: "user" | "assistant"; content: string }
export type Provider = "ollama" | "openai" | "mistral"

// NEXT_PUBLIC_ vars are inlined into the client bundle, so the browser can read them
export const OLLAMA_URL = process.env.NEXT_PUBLIC_OLLAMA_URL || "http://localhost:11434"
export const OLLAMA_MODEL = process.env.NEXT_PUBLIC_OLLAMA_MODEL || "deepseek-r1:8b"

const OLLAMA_HELP = `No se pudo conectar con Ollama en ${OLLAMA_URL}. Revisa que:
1. Ollama está arrancado (cierra la app de la barra de menús y usa la terminal).
2. Lo arrancaste con permiso para esta web: OLLAMA_ORIGINS="${typeof window === "undefined" ? "<url de la web>" : window.location.origin}" ollama serve
3. Tienes el modelo descargado: ollama pull ${OLLAMA_MODEL}
4. Usas Chrome o Firefox (Safari bloquea llamadas a localhost desde https).`

export async function* streamReply(provider: Provider, messages: Message[], signal?: AbortSignal) {
  if (provider === "ollama") {
    yield* streamOllama(messages, signal)
    return
  }

  // OpenAI and Mistral go through the server so the API keys never reach the browser
  const res = await fetch(ENDPOINTS.api[provider], {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
    signal,
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error)
  yield (data.message.content as string).trim()
}

// Called from the browser so "localhost" is the visitor's machine, not Vercel's server
async function* streamOllama(messages: Message[], signal?: AbortSignal) {
  let res: Response
  try {
    res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages: [{ role: "system", content: ABASCAL_PROMPT }, ...messages],
        stream: true,
      }),
      signal,
    })
  } catch (err) {
    if (signal?.aborted) throw err
    throw new Error(OLLAMA_HELP)
  }
  if (!res.ok || !res.body) {
    const detail = await res.text()
    throw new Error(res.status === 404 ? `Ollama no encuentra el modelo: ejecuta ollama pull ${OLLAMA_MODEL}` : `Ollama respondió ${res.status}: ${detail || OLLAMA_HELP}`)
  }

  // Ollama streams NDJSON: one JSON object per line, each with a chunk of message.content
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ""
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value
    const lines = buffer.split("\n")
    buffer = lines.pop() ?? ""
    for (const line of lines) {
      if (!line.trim()) continue
      const chunk = JSON.parse(line)
      if (chunk.error) throw new Error(chunk.error)
      if (chunk.message?.content) yield chunk.message.content as string
    }
  }
}
