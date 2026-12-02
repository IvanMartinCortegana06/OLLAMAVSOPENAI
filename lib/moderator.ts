import { stripExpression } from "@/lib/expression"
import { NAMES, PERSONALITIES, type Synthesis, type Turn } from "@/lib/debate"

// NEXT_PUBLIC_ vars are inlined into the client bundle, so the browser can read them
export const OLLAMA_URL = process.env.NEXT_PUBLIC_OLLAMA_URL || "http://localhost:11434"
export const OLLAMA_MODEL = process.env.NEXT_PUBLIC_OLLAMA_MODEL || "deepseek-r1:8b"

const OLLAMA_HELP = `No se pudo conectar con Ollama en ${OLLAMA_URL}. Revisa que:
1. Ollama está arrancado (cierra la app de la barra de menús y usa la terminal).
2. Lo arrancaste con permiso para esta web: OLLAMA_ORIGINS="${typeof window === "undefined" ? "<url de la web>" : window.location.origin}" ollama serve
3. Tienes el modelo descargado: ollama pull ${OLLAMA_MODEL}
4. Usas Chrome o Firefox (Safari bloquea llamadas a localhost desde https).`

const SYSTEM = `Eres DeepSeek, la moderadora neutral de un debate. Lee las intervenciones y redacta la conclusión en español.
- agreements: 1 a 3 puntos en los que ambos participantes coinciden.
- disagreements: 1 a 3 puntos en los que discrepan.
- openQuestion: una cuestión que haya quedado abierta, formulada como pregunta.
Sé fiel a lo que se dijo, no tomes partido y usa frases breves.`

const SCHEMA = {
  type: "object",
  properties: {
    agreements: { type: "array", items: { type: "string" } },
    disagreements: { type: "array", items: { type: "string" } },
    openQuestion: { type: "string" },
  },
  required: ["agreements", "disagreements", "openQuestion"],
}

// Called from the browser so "localhost" is the visitor's machine, not the server
export async function synthesize(question: string, turns: Turn[], signal?: AbortSignal): Promise<Synthesis> {
  const transcript = turns
    .map((t) => `${NAMES[t.speaker]} (${PERSONALITIES[t.personality].label}): ${stripExpression(t.content)}`)
    .join("\n\n")

  let res: Response
  try {
    res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: `Pregunta: "${question}"\n\n${transcript}` },
        ],
        format: SCHEMA,
        think: false,
        stream: false,
      }),
      signal,
    })
  } catch (err) {
    if (signal?.aborted) throw err
    throw new Error(OLLAMA_HELP)
  }
  if (!res.ok) {
    const detail = await res.text()
    throw new Error(
      res.status === 404
        ? `Ollama no encuentra el modelo: ejecuta ollama pull ${OLLAMA_MODEL}`
        : `Ollama respondió ${res.status}: ${detail || OLLAMA_HELP}`
    )
  }

  const data = await res.json()
  const raw = String(data.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "")
  let parsed: Partial<Synthesis>
  try {
    parsed = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1))
  } catch {
    throw new Error("DeepSeek no devolvió una síntesis válida")
  }
  const list = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : [])
  const synthesis = {
    agreements: list(parsed.agreements),
    disagreements: list(parsed.disagreements),
    openQuestion: String(parsed.openQuestion ?? "").trim(),
  }
  if (!synthesis.openQuestion && !synthesis.agreements.length && !synthesis.disagreements.length)
    throw new Error("DeepSeek devolvió una síntesis vacía")
  return synthesis
}
