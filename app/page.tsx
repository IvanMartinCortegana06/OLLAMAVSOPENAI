"use client"

import { useEffect, useRef, useState } from "react"
import { AiAvatar, LOOKS } from "@/components/ai-avatar"
import { stripExpression } from "@/lib/expression"
import { synthesize } from "@/lib/moderator"
import {
  MAX_QUESTION,
  NAMES,
  PERSONALITIES,
  ROLES,
  ROUNDS,
  type Debater,
  type PersonalityId,
  type Profiles,
  type Speaker,
  type Synthesis,
  type Turn,
} from "@/lib/debate"

type Status = "idle" | "debating" | "synthesizing" | "done" | "error"
type Failure = { stage: "debate" | "synthesis"; message: string }
type Item = { speaker: Speaker; personality?: PersonalityId; content?: string; synthesis?: Synthesis }
type Filter = "all" | Speaker

const PLAY_MS = 4000
const TOTAL_TURNS = ROUNDS * 2 + 1
const DEBATERS: Debater[] = ["openai", "mistral"]
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "openai", label: NAMES.openai },
  { id: "mistral", label: NAMES.mistral },
  { id: "ollama", label: `${NAMES.ollama} (síntesis)` },
]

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

  const [index, setIndex] = useState(0)
  const [filter, setFilter] = useState<Filter>("all")
  const [playing, setPlaying] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  const busy = status === "debating" || status === "synthesizing"
  const empty = !question.trim()

  const items: Item[] = [...turns, ...(synthesis ? [{ speaker: "ollama" as const, synthesis }] : [])]
  const visible = filter === "all" ? items : items.filter((i) => i.speaker === filter)
  const pos = Math.max(0, Math.min(index, visible.length - 1))
  const current = visible[pos]
  const hasNext = pos < visible.length - 1
  // While generating, more turns are coming, so playback may wait for them
  const canPlay = hasNext || busy

  useEffect(() => {
    if (!playing) return
    const id = setTimeout(() => {
      if (hasNext) {
        setIndex(pos + 1)
        if (pos + 1 >= visible.length - 1 && !busy) setPlaying(false)
      } else if (!busy) setPlaying(false)
    }, PLAY_MS)
    return () => clearTimeout(id)
  }, [playing, pos, hasNext, visible.length, busy])

  useEffect(() => () => abortRef.current?.abort(), [])

  async function moderate(q: string, debateTurns: Turn[], signal: AbortSignal) {
    setStatus("synthesizing")
    setFailure(null)
    try {
      setSynthesis(await synthesize(q, debateTurns, signal))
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
    setIndex(0)
    setFilter("all")
    setPlaying(false)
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

  function changeFilter(f: Filter) {
    setFilter(f)
    setIndex(0)
    setPlaying(false)
  }

  return (
    <main className="neu-page min-h-screen px-4 py-8 sm:py-12">
      <div className="neu-raised mx-auto flex w-full max-w-3xl flex-col gap-6 rounded-3xl p-4 sm:p-8">
        <header className="flex flex-wrap items-center gap-3">
          <div className="flex -space-x-2">
            {(["openai", "mistral", "ollama"] as const).map((s) => (
              <AiAvatar key={s} provider={s} size={36} />
            ))}
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-800 sm:text-2xl">Debate de IA</h1>
            <p className="text-sm text-gray-600">OpenAI y Mistral debaten · DeepSeek (Ollama) modera</p>
          </div>
        </header>

        {/* 1. Configuración */}
        <form onSubmit={handleSubmit} className="neu-inset flex flex-col gap-5 rounded-2xl p-4 sm:p-5" aria-label="Configuración del debate">
          <div className="flex flex-col gap-2">
            <label htmlFor="question" className="text-sm font-semibold text-gray-700">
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
                  <span className="size-3 rounded-full" style={{ background: LOOKS[d].color }} aria-hidden="true" />
                  Personalidad de {NAMES[d]}
                </label>
                <select
                  id={`profile-${d}`}
                  value={profiles[d]}
                  disabled={busy}
                  onChange={(e) => setProfiles({ ...profiles, [d]: e.target.value as PersonalityId })}
                  aria-describedby={`profile-${d}-desc`}
                  className="neu-btn neu-focus rounded-xl px-3 py-2.5 text-sm font-medium"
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

          <button
            type="submit"
            disabled={busy || empty}
            className="neu-btn self-stretch rounded-xl px-6 py-3 font-semibold sm:self-end"
          >
            {busy ? "Debatiendo…" : run ? "Nuevo debate" : "Iniciar debate"}
          </button>
        </form>

        {/* 2. Estado: carga y error */}
        <div role="status" aria-live="polite" className="empty:hidden">
          {status === "debating" && (
            <p className="flex items-center gap-3 text-sm text-gray-700">
              <AiAvatar provider={DEBATERS[turns.length % 2]} busy size={32} />
              {NAMES[DEBATERS[turns.length % 2]]} está preparando la intervención {turns.length + 1} de {ROUNDS * 2}…
            </p>
          )}
          {status === "synthesizing" && (
            <p className="flex items-center gap-3 text-sm text-gray-700">
              <AiAvatar provider="ollama" busy size={32} />
              DeepSeek está preparando la conclusión. Ya puedes recorrer las intervenciones.
            </p>
          )}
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

        {/* 3. Recorrido del debate */}
        {run && items.length > 0 && (
          <section aria-label="Intervenciones" className="flex flex-col gap-4">
            <p className="text-sm text-gray-700">
              <span className="font-semibold">Pregunta:</span> {run.question}
            </p>

            <div role="group" aria-label="Filtrar por participante" className="flex flex-wrap gap-2">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={filter === f.id}
                  onClick={() => changeFilter(f.id)}
                  className="neu-btn rounded-full px-3 py-1.5 text-sm font-medium"
                >
                  {f.label}
                </button>
              ))}
            </div>

            {current ? (
              <TurnCard key={`${filter}-${pos}`} item={current} />
            ) : (
              <p className="neu-inset rounded-2xl p-5 text-sm text-gray-700">
                {filter === "ollama" ? "La síntesis aún no está lista." : "Este participante aún no ha intervenido."}
              </p>
            )}

            <nav aria-label="Navegación por turnos" className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setIndex(pos - 1)}
                disabled={pos === 0}
                className="neu-btn rounded-xl px-4 py-2 text-sm font-semibold"
              >
                ← Anterior
              </button>
              <p aria-live="polite" className="order-first w-full text-center text-sm font-semibold text-gray-800 sm:order-none sm:w-auto">
                Turno {visible.length ? pos + 1 : 0} de {filter === "all" ? TOTAL_TURNS : visible.length}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPlaying(!playing)}
                  disabled={!playing && !canPlay}
                  aria-pressed={playing}
                  className="neu-btn rounded-xl px-4 py-2 text-sm font-semibold"
                >
                  {playing ? "❚❚ Pausar" : "▶ Reproducir"}
                </button>
                <button
                  type="button"
                  onClick={() => setIndex(pos + 1)}
                  disabled={!hasNext}
                  className="neu-btn rounded-xl px-4 py-2 text-sm font-semibold"
                >
                  Siguiente →
                </button>
              </div>
            </nav>
          </section>
        )}
      </div>
    </main>
  )
}

function TurnCard({ item }: { item: Item }) {
  const look = LOOKS[item.speaker]
  const header = (
    <div className="flex items-center gap-3">
      <AiAvatar provider={item.speaker} reply={item.content} size={44} />
      <div>
        <p className="font-semibold text-gray-800">{NAMES[item.speaker]}</p>
        <p className="text-xs text-gray-700">
          {ROLES[item.speaker]}
          {item.personality && <> · Personalidad {PERSONALITIES[item.personality].label.toLowerCase()}</>}
        </p>
      </div>
    </div>
  )

  if (item.synthesis) {
    const s = item.synthesis
    return (
      <article
        className="neu-inset flex flex-col gap-4 rounded-2xl border-2 p-5"
        style={{ borderColor: look.color }}
        aria-label="Síntesis de la moderadora"
      >
        {header}
        <h2 className="text-lg font-bold" style={{ color: look.color }}>
          Conclusión de la moderadora
        </h2>
        <SynthesisList title="Acuerdos" points={s.agreements} />
        <SynthesisList title="Desacuerdos" points={s.disagreements} />
        {s.openQuestion && (
          <div>
            <h3 className="mb-1 text-sm font-bold uppercase tracking-wide text-gray-700">Cuestión abierta</h3>
            <p className="text-gray-800 italic">{s.openQuestion}</p>
          </div>
        )}
      </article>
    )
  }

  return (
    <article className="neu-raised flex flex-col gap-3 rounded-2xl border-l-4 p-5" style={{ borderColor: look.color }}>
      {header}
      <p className="whitespace-pre-wrap leading-relaxed text-gray-800">{stripExpression(item.content ?? "")}</p>
    </article>
  )
}

function SynthesisList({ title, points }: { title: string; points: string[] }) {
  if (!points.length) return null
  return (
    <div>
      <h3 className="mb-1 text-sm font-bold uppercase tracking-wide text-gray-700">{title}</h3>
      <ul className="list-disc space-y-1 pl-5 text-gray-800">
        {points.map((p, i) => (
          <li key={i}>{p}</li>
        ))}
      </ul>
    </div>
  )
}
