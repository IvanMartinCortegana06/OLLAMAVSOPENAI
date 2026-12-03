"use client"

import { useEffect, useState } from "react"
import { AiAvatar, LOOKS } from "@/components/ai-avatar"
import { EXPRESSIONS, type Expression } from "@/lib/expression"
import { NAMES, PERSONALITIES, ROLES, type PersonalityId, type Speaker, type Synthesis } from "@/lib/debate"

// One step of the dialogue: a debater turn, a moderator remark or the final synthesis
export type Item = {
  modelo: Speaker
  personalidad?: PersonalityId
  texto?: string
  expresion: Expression
  synthesis?: Synthesis
}
type Filter = "all" | Speaker

const PLAY_MS = 4000
const SPEAKERS: Speaker[] = ["openai", "mistral", "ollama"]
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "openai", label: NAMES.openai },
  { id: "mistral", label: NAMES.mistral },
  { id: "ollama", label: `${NAMES.ollama} (moderadora)` },
]

// Avatars shrink on narrow screens so the cast never pushes the dialogue down
function useNarrow() {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)")
    const update = () => setNarrow(mq.matches)
    update()
    mq.addEventListener("change", update)
    return () => mq.removeEventListener("change", update)
  }, [])
  return narrow
}

// Shared by the real debate and the 28-state test, so both play expressions the same way
export function DebateViewer({
  question,
  items,
  total,
  waitingFor,
  busy = false,
}: {
  question: string
  items: Item[]
  total: number
  waitingFor?: Speaker
  busy?: boolean
}) {
  const [index, setIndex] = useState(0)
  const [filter, setFilter] = useState<Filter>("all")
  const [playing, setPlaying] = useState(false)
  const narrow = useNarrow()

  const visible = filter === "all" ? items : items.filter((i) => i.modelo === filter)
  const pos = Math.max(0, Math.min(index, visible.length - 1))
  const current = visible[pos] as Item | undefined
  const hasNext = pos < visible.length - 1
  // While generating, more turns are coming, so playback may wait for them
  const canPlay = hasNext || busy
  const conclusion = visible.findIndex((i) => i.synthesis)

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

  function changeFilter(f: Filter) {
    setFilter(f)
    setIndex(0)
    setPlaying(false)
  }

  // Changes on every step, so moving back and forth replays the turn's expression
  const step = `${filter}-${pos}-${current?.modelo}`

  return (
    <section aria-label="Intervenciones" className="flex flex-col gap-4">
      <p className="text-base text-gray-800">
        <span className="font-semibold">Pregunta:</span> {question}
      </p>

      {/* Cast: the active speaker is raised and labelled, so it reads without animation too */}
      <ul aria-label="Participantes" className="grid grid-cols-3 gap-2 sm:gap-4">
        {SPEAKERS.map((s) => {
          const active = current?.modelo === s
          const waiting = waitingFor === s
          return (
            <li
              key={s}
              aria-current={active ? "true" : undefined}
              className={`flex flex-col items-center gap-1 rounded-2xl p-2 text-center transition-shadow sm:p-3 ${active ? "neu-inset" : "opacity-80"}`}
              style={active ? { outline: `3px solid ${LOOKS[s].color}`, outlineOffset: 2 } : undefined}
            >
              <AiAvatar
                provider={s}
                size={narrow ? 48 : 72}
                busy={waiting}
                cue={active && current ? { id: step, expression: current.expresion } : { id: `rest-${step}`, expression: "idle" }}
              />
              <span className="text-sm font-bold" style={{ color: LOOKS[s].color }}>
                {NAMES[s]}
              </span>
              <span className={`text-xs ${s === "ollama" ? "rounded-full px-2 font-semibold text-white" : "text-gray-700"}`} style={s === "ollama" ? { background: LOOKS.ollama.color } : undefined}>
                {ROLES[s]}
              </span>
              <span className={`text-xs font-semibold ${active || waiting ? "text-gray-900" : "invisible"}`}>
                {waiting ? "Preparando…" : "▶ Habla"}
              </span>
            </li>
          )
        })}
      </ul>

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
        <TurnCard key={step} item={current} />
      ) : (
        <p className="neu-inset rounded-2xl p-5 text-sm text-gray-700">
          {filter === "ollama" ? "La moderadora aún no ha intervenido." : "Este participante aún no ha intervenido."}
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
          Turno {visible.length ? pos + 1 : 0} de {filter === "all" ? total : visible.length}
          {current && <span className="sr-only">, habla {NAMES[current.modelo]}</span>}
        </p>
        <div className="flex flex-wrap gap-2">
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
      {conclusion >= 0 && pos !== conclusion && (
        <button
          type="button"
          onClick={() => {
            setIndex(conclusion)
            setPlaying(false)
          }}
          className="neu-btn self-center rounded-xl px-4 py-2 text-sm font-semibold"
          style={{ color: LOOKS.ollama.color }}
        >
          Ir a la conclusión de {NAMES.ollama}
        </button>
      )}
    </section>
  )
}

function TurnCard({ item }: { item: Item }) {
  const look = LOOKS[item.modelo]
  const header = (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <p className="font-bold" style={{ color: look.color }}>
        {NAMES[item.modelo]}
      </p>
      <p className="text-xs text-gray-700">
        {ROLES[item.modelo]}
        {item.personalidad && <> · Personalidad {PERSONALITIES[item.personalidad].label.toLowerCase()}</>}
      </p>
      <p className="ml-auto rounded-full bg-white/60 px-2 py-0.5 text-xs text-gray-800">
        Expresión: {EXPRESSIONS[item.expresion].label} <code className="text-gray-600">{item.expresion}</code>
      </p>
    </div>
  )

  if (item.synthesis) {
    const s = item.synthesis
    return (
      <article
        className="neu-raised flex flex-col gap-4 rounded-2xl border-2 p-5"
        style={{ borderColor: look.color }}
        aria-label="Conclusión de la moderadora"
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
      <p className="whitespace-pre-wrap leading-relaxed text-gray-800">{item.texto}</p>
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
