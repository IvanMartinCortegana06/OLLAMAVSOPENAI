import { chat, missingKeys, type ChatMessage } from "@/lib/llm"
import { EXPRESSION_RULE, parseReply } from "@/lib/expression"
import {
  isPersonality,
  MAX_QUESTION,
  NAMES,
  PERSONALITIES,
  ROUNDS,
  type Debater,
  type PersonalityId,
  type Profiles,
  type Turn,
} from "@/lib/debate"

// Four model calls in a row; the default function limit could cut the stream
export const maxDuration = 300

function systemPrompt(question: string, speaker: Debater, personality: PersonalityId) {
  const rival = NAMES[speaker === "openai" ? "mistral" : "openai"]
  const p = PERSONALITIES[personality]
  return `Participas en un debate contra ${rival} sobre la pregunta: "${question}".
Tu personalidad es ${p.label}: ${p.description}
Argumenta siempre con ese estilo, de forma que se note.
- Escribe en español, en un solo párrafo de 60 a 110 palabras.
- Elige la expresión según lo que dices en ESTA intervención, no según tu personalidad: por ejemplo, una personalidad escéptica usa wary al poner en duda una afirmación y affirm cuando el rival aporta una evidencia convincente.
- Si ya ha hablado tu rival, responde a lo que ha dicho antes de añadir tu argumento.
- No te presentes ni repitas la pregunta.
${EXPRESSION_RULE}`
}

// Own turns are "assistant", the rival's are "user"; consecutive same-role messages are merged
function history(question: string, speaker: Debater, turns: Turn[]): ChatMessage[] {
  const opening = turns.length ? "" : " Abres tú el debate: nadie ha hablado aún, así que expón tu postura inicial."
  const messages: ChatMessage[] = [{ role: "user", content: `Pregunta del debate: "${question}".${opening}` }]
  for (const t of turns) {
    const own = t.modelo === speaker
    const content = own ? JSON.stringify({ texto: t.texto, expresion: t.expresion }) : `${NAMES[t.modelo]}: ${t.texto}`
    const last = messages.at(-1)!
    if (last.role === (own ? "assistant" : "user")) last.content += `\n\n${content}`
    else messages.push({ role: own ? "assistant" : "user", content })
  }
  if (messages.at(-1)!.role === "assistant") messages.push({ role: "user", content: "Continúa." })
  return messages
}

// Streams NDJSON: one {turn} line per intervention, then {done} or {error}
export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const question = typeof body?.question === "string" ? body.question.trim() : ""
  const profiles = body?.profiles as Partial<Profiles> | undefined

  if (!question) return Response.json({ error: "La pregunta no puede estar vacía" }, { status: 400 })
  if (question.length > MAX_QUESTION)
    return Response.json({ error: `La pregunta admite como máximo ${MAX_QUESTION} caracteres` }, { status: 400 })
  if (!isPersonality(profiles?.openai) || !isPersonality(profiles?.mistral))
    return Response.json({ error: "Personalidad desconocida" }, { status: 400 })
  const missing = missingKeys()
  if (missing.length) return Response.json({ error: `Falta ${missing.join(" y ")} en .env.local` }, { status: 500 })

  const chosen = profiles as Profiles
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => controller.enqueue(encoder.encode(JSON.stringify(data) + "\n"))
      const turns: Turn[] = []
      try {
        for (let i = 0; i < ROUNDS * 2; i++) {
          const speaker: Debater = i % 2 ? "mistral" : "openai"
          const personality = chosen[speaker]
          const raw = await chat(
            speaker,
            [{ role: "system", content: systemPrompt(question, speaker, personality) }, ...history(question, speaker, turns)],
            request.signal
          )
          // The server knows who spoke and with which personality; the model only supplies texto and expresion
          const turn: Turn = { modelo: speaker, personalidad: personality, ...parseReply(raw) }
          turns.push(turn)
          send({ turn })
        }
        send({ done: true })
      } catch (err) {
        if (!request.signal.aborted) send({ error: err instanceof Error ? err.message : String(err) })
      }
      controller.close()
    },
  })
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8" } })
}
