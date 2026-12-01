"use client"

import { useEffect, useRef, useState } from "react"
import { ENDPOINTS, OLLAMA_MODEL } from "@/lib/endpoints"
import { ABASCAL_PROMPT } from "@/lib/personality"

type Message = { role: "user" | "assistant"; content: string }
type Provider = "ollama" | "openai" | "mistral"
type Debater = "ollama" | "openai"
type Mode = Provider | "debate"
type Turn = { speaker: Debater; content: string }

const MODES: { id: Mode; label: string }[] = [
  { id: "ollama", label: "Abascal · Ollama" },
  { id: "openai", label: "Sánchez · OpenAI" },
  { id: "mistral", label: "Moderador · Mistral" },
  { id: "debate", label: "Debate" },
]

const NAMES: Record<Debater, string> = { ollama: "Abascal", openai: "Sánchez" }
const OTHER: Record<Debater, Debater> = { ollama: "openai", openai: "ollama" }

const CARD_SHADOW = "shadow-[6px_6px_12px_#a3b1c6,-6px_-6px_12px_#ffffff]"
const BUTTON = `rounded-xl px-4 py-2 text-sm font-medium text-gray-700 ${CARD_SHADOW} active:shadow-[inset_4px_4px_8px_#a3b1c6,inset_-4px_-4px_8px_#ffffff]`

// Ollama is called from the browser so it reaches the visitor's own localhost, not Vercel's
async function askOllama(messages: Message[]) {
  try {
    const res = await fetch(ENDPOINTS.ollama.chat, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages: [{ role: "system", content: ABASCAL_PROMPT }, ...messages],
        stream: false,
      }),
    })
    if (!res.ok) return `Error: ${await res.text()}`
    const data = await res.json()
    return (data.message.content as string).trim()
  } catch {
    return "Error: no se pudo conectar con Ollama en http://localhost:11434 (¿está arrancado con OLLAMA_ORIGINS configurado?)"
  }
}

async function ask(provider: Provider, messages: Message[]) {
  if (provider === "ollama") return askOllama(messages)
  const res = await fetch(ENDPOINTS.api[provider], {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
  })
  const data = await res.json()
  return res.ok ? (data.message.content as string).trim() : `Error: ${data.error}`
}

// Each speaker sees its own turns as "assistant" and the rival's as "user"
function debateHistory(speaker: Debater, topic: string, turns: Turn[]): Message[] {
  return [
    {
      role: "user",
      content: `Estás en un debate televisado contra ${NAMES[OTHER[speaker]]}. Tema: "${topic}". Responde a tu rival directamente, en una sola intervención breve.`,
    },
    ...turns.map((t): Message => ({
      role: t.speaker === speaker ? "assistant" : "user",
      content: t.speaker === speaker ? t.content : `${NAMES[t.speaker]}: ${t.content}`,
    })),
  ]
}

export default function Page() {
  const [mode, setMode] = useState<Mode>("ollama")
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)

  const [topic, setTopic] = useState("")
  const [turns, setTurns] = useState<Turn[]>([])
  const [pending, setPending] = useState<Turn | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" })
  }, [messages, turns, pending, loading])

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    const text = input.trim()
    if (!text || loading) return
    setInput("")

    if (mode === "debate") {
      setTopic(text)
      setTurns([])
      setPending(null)
      await generate("ollama", text, [])
      return
    }

    const next: Message[] = [...messages, { role: "user", content: text }]
    setMessages(next)
    setLoading(true)
    try {
      const content = await ask(mode, next)
      setMessages([...next, { role: "assistant", content }])
    } finally {
      setLoading(false)
    }
  }

  async function generate(speaker: Debater, debateTopic: string, history: Turn[]) {
    setLoading(true)
    try {
      const content = await ask(speaker, debateHistory(speaker, debateTopic, history))
      setPending({ speaker, content })
    } finally {
      setLoading(false)
    }
  }

  function approve() {
    if (!pending) return
    const next = [...turns, pending]
    setTurns(next)
    setPending(null)
    generate(OTHER[pending.speaker], topic, next)
  }

  function regenerate() {
    if (!pending) return
    const speaker = pending.speaker
    setPending(null)
    generate(speaker, topic, turns)
  }

  function changeMode(m: Mode) {
    if (m === mode) return
    setMode(m)
    setMessages([])
    setTopic("")
    setTurns([])
    setPending(null)
  }

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-[#e0e5ec]">
      <div className="flex h-[80vh] w-[90vw] max-w-2xl flex-col gap-4 rounded-3xl bg-[#e0e5ec] p-6 shadow-[12px_12px_24px_#a3b1c6,-12px_-12px_24px_#ffffff]">
        <div className="flex gap-2 rounded-2xl p-1.5 shadow-[inset_4px_4px_8px_#a3b1c6,inset_-4px_-4px_8px_#ffffff]">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              disabled={loading}
              onClick={() => changeMode(m.id)}
              className={`flex-1 rounded-xl px-4 py-2 text-sm font-medium transition-all ${
                mode === m.id
                  ? "text-gray-800 shadow-[4px_4px_8px_#a3b1c6,-4px_-4px_8px_#ffffff]"
                  : "text-gray-400 hover:text-gray-600"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div ref={scrollRef} className="flex flex-1 flex-col gap-3 overflow-y-auto p-2">
          {mode !== "debate" &&
            messages.map((m, i) => (
              <div
                key={i}
                className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-gray-700 ${CARD_SHADOW} ${
                  m.role === "user" ? "self-end" : "self-start"
                }`}
              >
                {m.content}
              </div>
            ))}

          {mode === "debate" && (
            <>
              {topic ? (
                <div className="self-center text-sm text-gray-500">Tema: {topic}</div>
              ) : (
                <div className="self-center text-sm text-gray-400">Escribe un tema para que empiece el debate</div>
              )}
              {turns.map((t, i) => (
                <div
                  key={i}
                  className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-gray-700 ${CARD_SHADOW} ${
                    t.speaker === "ollama" ? "self-start" : "self-end"
                  }`}
                >
                  <div className="mb-1 text-xs font-semibold text-gray-500">{NAMES[t.speaker]}</div>
                  {t.content}
                </div>
              ))}
              {pending && (
                <div
                  className={`flex max-w-[80%] flex-col gap-3 rounded-2xl border-2 border-dashed border-gray-300 px-4 py-3 text-gray-700 ${
                    pending.speaker === "ollama" ? "self-start" : "self-end"
                  }`}
                >
                  <div className="text-xs font-semibold text-gray-500">
                    {NAMES[pending.speaker]} · pendiente de aprobación
                  </div>
                  <div className="whitespace-pre-wrap">{pending.content}</div>
                  <div className="flex gap-2">
                    <button type="button" onClick={approve} className={BUTTON}>
                      Enviar a {NAMES[OTHER[pending.speaker]]}
                    </button>
                    <button type="button" onClick={regenerate} className={BUTTON}>
                      Regenerar
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {loading && (
            <div className="self-start px-4 py-3 text-gray-400">
              {mode === "debate" ? `${NAMES[(turns.length % 2 ? "openai" : "ollama")]} está pensando...` : "Pensando..."}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit}>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
            placeholder={mode === "debate" ? "Tema del debate..." : "Escribe un mensaje..."}
            className="w-full rounded-2xl bg-[#e0e5ec] px-5 py-4 text-gray-700 placeholder:text-gray-400 shadow-[inset_6px_6px_12px_#a3b1c6,inset_-6px_-6px_12px_#ffffff] outline-none"
          />
        </form>
      </div>
    </div>
  )
}
