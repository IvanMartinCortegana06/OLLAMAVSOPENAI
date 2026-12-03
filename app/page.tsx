"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { AiAvatar, LOOKS } from "@/components/ai-avatar"
import { DebateViewer, type Item } from "@/components/debate-viewer"
import { PageShell } from "@/components/page-shell"
import {
  MAX_QUESTION,
  NAMES,
  PERSONALITIES,
  ROUNDS,
  type Debater,
  type PersonalityId,
  type Profiles,
  type Synthesis,
  type Turn,
} from "@/lib/debate"

type Status = "idle" | "debating" | "synthesizing" | "done" | "error"
type Failure = { stage: "debate" | "synthesis"; message: string }

const TOTAL_TURNS = ROUNDS * 2 + 1
const DEBATERS: Debater[] = ["openai", "mistral"]

// Reads the NDJSON stream from /api/debate, reporting each turn as it arrives
async function fetchDebate(question: string, profiles: Profiles, signal: AbortSignal, onTurn: (t: Turn) => void) {
  const res = await fetch("/api/debate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, profiles }),
    signal,
  })
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => null)
    throw new Error(data?.error ?? `El servidor respondió ${res.status}`)
  }
  const turns: Turn[] = []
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
      const data = JSON.parse(line)
      if (data.error) throw new Error(data.error)
      if (data.turn) {
        turns.push(data.turn)
        onTurn(data.turn)
      }
    }
  }
  if (turns.length < ROUNDS * 2) throw new Error("El debate se interrumpió antes de terminar")
  return turns
}

async function fetchSynthesis(question: string, turns: Turn[], signal: AbortSignal): Promise<Synthesis> {
  const res = await fetch("/api/moderate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, turns }),
    signal,
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.synthesis) throw new Error(data?.error ?? `El servidor respondió ${res.status}`)
  return data.synthesis
}

export default function Page() {
  const [question, setQuestion] = useState("")
  const [profiles, setProfiles] = useState<Profiles>({ openai: "analitica", mistral: "esceptica" })

  // The request being shown, kept so a retry repeats it exactly
  const [run, setRun] = useState<{ question: string; profiles: Profiles } | null>(null)
  const [turns, setTurns] = useState<Turn[]>([])
  const [synthesis, setSynthesis] = useState<Synthesis | null>(null)
  const [status, setStatus] = useState<Status>("idle")
  const [failure, setFailure] = useState<Failure | null>(null)
  const [touched, setTouched] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  const busy = status === "debating" || status === "synthesizing"
  const empty = !question.trim()
  const items: Item[] = [...turns, ...(synthesis ? [{ modelo: "ollama" as const, expresion: synthesis.expresion, synthesis }] : [])]
  const waitingFor = status === "debating" ? DEBATERS[turns.length % 2] : status === "synthesizing" ? "ollama" : undefined

  useEffect(() => () => abortRef.current?.abort(), [])

  async function moderate(q: string, debateTurns: Turn[], signal: AbortSignal) {
    setStatus("synthesizing")
    setFailure(null)
    try {
      setSynthesis(await fetchSynthesis(q, debateTurns, signal))
      setStatus("done")
    } catch (err) {
      if (signal.aborted) return
      setFailure({ stage: "synthesis", message: err instanceof Error ? err.message : String(err) })
      setStatus("error")
    }
  }

  async function start(q: string, p: Profiles) {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setRun({ question: q, profiles: p })
    setTurns([])
    setSynthesis(null)
    setFailure(null)
    setStatus("debating")

    let debateTurns: Turn[]
    try {
      debateTurns = await fetchDebate(q, p, controller.signal, (t) => setTurns((prev) => [...prev, t]))
    } catch (err) {
      if (controller.signal.aborted) return
      setFailure({ stage: "debate", message: err instanceof Error ? err.message : String(err) })
      setStatus("error")
      return
    }
    await moderate(q, debateTurns, controller.signal)
  }

  function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    setTouched(true)
    if (empty || busy) return
    start(question.trim(), profiles)
  }

  function retry() {
    if (!run || !failure) return
    if (failure.stage === "synthesis") {
      const controller = new AbortController()
      abortRef.current = controller
      moderate(run.question, turns, controller.signal)
    } else start(run.question, run.profiles)
  }

  return (
    <PageShell
      subtitle="OpenAI y Mistral debaten · DeepSeek (Ollama) modera"
      nav={
        <Link href="/prueba" className="neu-btn rounded-xl px-4 py-2 text-sm font-semibold">
          Prueba de los 28 estados →
        </Link>
      }
    >
      {/* 1. Configuración */}
      <form onSubmit={handleSubmit} className="neu-inset flex flex-col gap-5 rounded-2xl p-4 sm:p-5" aria-label="Configuración del debate">
        <div className="flex flex-col gap-2">
          <label htmlFor="question" className="text-base font-bold text-gray-800">
            Pregunta del debate
          </label>
          <textarea
            id="question"
            rows={2}
            maxLength={MAX_QUESTION}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault()
                e.currentTarget.form?.requestSubmit()
              }
            }}
            aria-invalid={touched && empty}
            aria-describedby="question-hint"
            placeholder="¿Debería prohibirse el uso de IA en las pruebas prácticas de programación?"
            className="neu-raised neu-focus resize-none rounded-xl px-4 py-3 text-gray-800 placeholder:text-gray-500"
          />
          <p id="question-hint" className={`text-xs ${touched && empty ? "font-semibold text-red-700" : "text-gray-600"}`}>
            {touched && empty ? "Escribe una pregunta para empezar." : "Intro para lanzar el debate · Mayús+Intro para salto de línea"}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {DEBATERS.map((d) => (
            <div key={d} className="flex flex-col gap-2">
              <label htmlFor={`profile-${d}`} className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                <AiAvatar provider={d} size={28} />
                Personalidad de {NAMES[d]}
              </label>
              <select
                id={`profile-${d}`}
                value={profiles[d]}
                disabled={busy}
                onChange={(e) => setProfiles({ ...profiles, [d]: e.target.value as PersonalityId })}
                aria-describedby={`profile-${d}-desc`}
                className="neu-btn neu-focus rounded-xl px-3 py-2.5 text-sm font-medium"
                style={{ borderLeft: `4px solid ${LOOKS[d].color}` }}
              >
                {Object.entries(PERSONALITIES).map(([id, p]) => (
                  <option key={id} value={id}>
                    {p.label}
                  </option>
                ))}
              </select>
              <p id={`profile-${d}-desc`} className="min-h-10 text-sm text-gray-700">
                {PERSONALITIES[profiles[d]].description}
              </p>
            </div>
          ))}
        </div>

        <button type="submit" disabled={busy || empty} className="neu-btn self-stretch rounded-xl px-6 py-3 font-semibold sm:self-end">
          {busy ? "Debatiendo…" : run ? "Nuevo debate" : "Iniciar debate"}
        </button>
      </form>

      {/* 2. Estado: carga y error */}
      <div role="status" aria-live="polite" className="text-sm text-gray-700 empty:hidden">
        {status === "debating" && `${NAMES[DEBATERS[turns.length % 2]]} está preparando la intervención ${turns.length + 1} de ${ROUNDS * 2}…`}
        {status === "synthesizing" && `${NAMES.ollama} está preparando la conclusión. Ya puedes recorrer las intervenciones.`}
      </div>
      {failure && (
        <div role="alert" className="neu-inset flex flex-col gap-3 rounded-2xl border-l-4 border-red-700 p-4">
          <p className="font-semibold text-red-800">
            {failure.stage === "debate" ? "No se pudo completar el debate" : "No se pudo generar la síntesis"}
          </p>
          <p className="whitespace-pre-wrap text-sm text-gray-800">{failure.message}</p>
          <button type="button" onClick={retry} className="neu-btn self-start rounded-xl px-4 py-2 text-sm font-semibold">
            Reintentar {failure.stage === "synthesis" ? "la síntesis" : "el debate"}
          </button>
        </div>
      )}

      {/* 3. Recorrido del debate; a new run remounts it so it starts on turn 1 */}
      {run && (items.length > 0 || busy) && (
        <DebateViewer
          key={`${run.question}-${run.profiles.openai}-${run.profiles.mistral}-${turns.length === 0}`}
          question={run.question}
          items={items}
          total={TOTAL_TURNS}
          waitingFor={waitingFor}
          busy={busy}
        />
      )}
    </PageShell>
  )
}
