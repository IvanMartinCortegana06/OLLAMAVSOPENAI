import { EXPRESSION_RULE, parseReply } from "@/lib/expression"
import { ENDPOINTS, OLLAMA_MODEL, OLLAMA_URL } from "@/lib/endpoints"
import { NAMES, PERSONALITIES, type Synthesis, type Turn } from "@/lib/debate"

// Server only. Locally OLLAMA_URL is your own Ollama; on Vercel point it at https://ollama.com with OLLAMA_API_KEY
const OLLAMA_API_KEY = process.env.OLLAMA_API_KEY

const OLLAMA_HELP = `No se pudo conectar con Ollama en ${OLLAMA_URL}. Revisa que:
1. En local: Ollama está arrancado (ollama serve) y tienes el modelo (ollama pull ${OLLAMA_MODEL}).
2. En Vercel: OLLAMA_URL=https://ollama.com, OLLAMA_API_KEY y un modelo cloud en OLLAMA_MODEL.`

const SYSTEM = `Eres DeepSeek, la moderadora neutral de un debate. Lee las intervenciones y redacta la conclusión en español.
Sé fiel a lo que se dijo, no tomes partido y usa frases breves.
${EXPRESSION_RULE}
En "texto" pon a su vez un objeto JSON con:
- agreements: 1 a 3 puntos en los que ambos participantes coinciden.
- disagreements: 1 a 3 puntos en los que discrepan.
- openQuestion: una cuestión que haya quedado abierta, formulada como pregunta.
Como moderadora, la expresión resume el tono del debate: por ejemplo affirm si hubo consenso, ponder si quedó equilibrado o dizzy si fue caótico.`

const SCHEMA = {
  type: "object",
  properties: {
    texto: {
      type: "object",
      properties: {
        agreements: { type: "array", items: { type: "string" } },
        disagreements: { type: "array", items: { type: "string" } },
        openQuestion: { type: "string" },
      },
      required: ["agreements", "disagreements", "openQuestion"],
    },
    expresion: { type: "string" },
  },
  required: ["texto", "expresion"],
}

export async function synthesize(question: string, turns: Turn[], signal?: AbortSignal): Promise<Synthesis> {
  const transcript = turns
    .map((t) => `${NAMES[t.modelo]} (${PERSONALITIES[t.personalidad].label}): ${t.texto}`)
    .join("\n\n")

  let res: Response
  try {
    res = await fetch(ENDPOINTS.ollama.chat, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(OLLAMA_API_KEY && { Authorization: `Bearer ${OLLAMA_API_KEY}` }),
      },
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
        ? `Ollama no encuentra el modelo ${OLLAMA_MODEL}`
        : `Ollama respondió ${res.status}: ${detail.slice(0, 200) || OLLAMA_HELP}`
    )
  }

  const data = await res.json()
  const raw = String(data.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "")
  // The expression is validated like the debaters'; the conclusion itself is nested under texto
  const { expresion } = parseReply(raw)
  let parsed: { texto?: Partial<Synthesis> } & Partial<Synthesis>
  try {
    parsed = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1))
  } catch {
    throw new Error("DeepSeek no devolvió una síntesis válida")
  }
  const body = typeof parsed.texto === "object" && parsed.texto ? parsed.texto : parsed
  const list = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : [])
  const synthesis: Synthesis = {
    modelo: "ollama",
    agreements: list(body.agreements),
    disagreements: list(body.disagreements),
    openQuestion: String(body.openQuestion ?? "").trim(),
    expresion,
  }
  if (!synthesis.openQuestion && !synthesis.agreements.length && !synthesis.disagreements.length)
    throw new Error("DeepSeek devolvió una síntesis vacía")
  return synthesis
}
