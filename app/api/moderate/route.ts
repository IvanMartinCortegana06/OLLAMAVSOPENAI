import { synthesize } from "@/lib/moderator"
import { isPersonality, MAX_QUESTION, type Turn } from "@/lib/debate"
import { isExpression } from "@/lib/expression"

// DeepSeek runs on reasoning hardware that can be slow; give it room on Vercel
export const maxDuration = 120

function isTurn(t: unknown): t is Turn {
  const turn = t as Turn
  return (
    (turn?.modelo === "openai" || turn?.modelo === "mistral") &&
    isPersonality(turn.personalidad) &&
    typeof turn.texto === "string" &&
    isExpression(turn.expresion)
  )
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const question = typeof body?.question === "string" ? body.question.trim() : ""
  const turns = body?.turns

  if (!question || question.length > MAX_QUESTION) return Response.json({ error: "Pregunta no válida" }, { status: 400 })
  if (!Array.isArray(turns) || !turns.length || !turns.every(isTurn))
    return Response.json({ error: "Intervenciones no válidas" }, { status: 400 })

  try {
    return Response.json({ synthesis: await synthesize(question, turns, request.signal) })
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 502 })
  }
}
