"use client"

import Link from "next/link"
import { DebateViewer, type Item } from "@/components/debate-viewer"
import { PageShell } from "@/components/page-shell"
import { EXPRESSIONS, type Expression } from "@/lib/expression"
import { NAMES } from "@/lib/debate"

const QUESTION = "¿Deberían los institutos permitir la IA en los exámenes?"

// One scripted turn per BoopFace state, in catalog order, shared among the three avatars
const SCRIPT: [Item["modelo"], Expression, string][] = [
  ["ollama", "idle", "Bienvenidos. Hoy debatimos si la IA debería entrar en los exámenes. OpenAI abre."],
  ["openai", "bored", "Otra vez este tema… pero vale: prohibirla es mirar hacia otro lado."],
  ["mistral", "waiting-spin", "Estoy esperando a que concretes: ¿en qué exámenes y con qué límites?"],
  ["openai", "waiting-wrap", "Le doy vueltas a tu pregunta; la respuesta depende del tipo de prueba."],
  ["ollama", "waiting-wave", "Esperamos con paciencia a que alguien aporte datos concretos."],
  ["mistral", "input", "Tomo nota de cada afirmación para revisarla después."],
  ["openai", "affirm", "Coincido en que un examen de memoria no debería permitir IA."],
  ["mistral", "success", "Perfecto, entonces ya hemos acotado el problema."],
  ["openai", "failure", "Reconozco que mi primer argumento era demasiado general."],
  ["mistral", "wary", "¿Qué evidencias hay de que la IA mejore lo que se aprende?"],
  ["ollama", "inspect", "Analicemos con lupa: ninguno ha citado todavía un estudio."],
  ["openai", "observe", "Fijémonos en lo que ya pasa en las aulas: el alumnado la usa a diario."],
  ["mistral", "think", "Déjame pensar en cómo evaluar sin que la IA haga el trabajo."],
  ["openai", "ponder", "Por un lado gana autonomía; por otro, se pierde la práctica."],
  ["mistral", "bow", "Te pido disculpas: antes te interrumpí."],
  ["openai", "angry", "¡Es inaceptable suspender a quien usa una herramienta del mundo real!"],
  ["mistral", "refuse", "Me niego a aceptar que copiar sea una competencia."],
  ["openai", "shake", "No pienso ni mirar ese argumento: confunde usar con copiar."],
  ["mistral", "surprise", "¿De verdad propones exámenes con chat abierto?"],
  ["openai", "love", "¡Me encanta la idea de evaluar cómo se le pregunta a la IA!"],
  ["mistral", "wink", "Entonces que la IA haga también la recuperación, ¿no?"],
  ["openai", "smug", "Lo dije desde el principio: el problema es el examen, no la IA."],
  ["mistral", "bounce", "¡Por fin un punto en común: cambiar el formato de examen!"],
  ["openai", "smug-bounce", "Admitirás que esa propuesta era mía."],
  ["ollama", "dizzy", "Demasiadas ideas a la vez; ordenémoslas."],
  ["ollama", "random", "¿Quién cierra? Lo dejo al azar… le toca a Mistral."],
  ["mistral", "sleep", "Tanta vuelta me está dando sueño…"],
  ["ollama", "wake", "¡Despertad! Llega la conclusión."],
]

const ITEMS: Item[] = SCRIPT.map(([modelo, expresion, texto]) => ({
  modelo,
  expresion,
  texto,
  personalidad: modelo === "openai" ? "creativa" : modelo === "mistral" ? "esceptica" : undefined,
}))

// Every catalog state must appear exactly once; a broken script fails loudly in development
if (new Set(SCRIPT.map(([, e]) => e)).size !== Object.keys(EXPRESSIONS).length)
  throw new Error("La prueba debe incluir los 28 estados una sola vez")

export default function Prueba() {
  return (
    <PageShell
      title="Prueba de los 28 estados"
      subtitle="Debate de ejemplo con un turno por expresión de BoopFace"
      nav={
        <Link href="/" className="neu-btn rounded-xl px-4 py-2 text-sm font-semibold">
          ← Debate real
        </Link>
      }
    >
      <DebateViewer question={QUESTION} items={ITEMS} total={ITEMS.length} />

      <details className="neu-inset rounded-2xl p-4 text-sm text-gray-800">
        <summary className="cursor-pointer font-semibold">Catálogo comprobado ({SCRIPT.length} estados)</summary>
        <ol className="mt-3 grid gap-1 sm:grid-cols-2">
          {SCRIPT.map(([modelo, e], i) => (
            <li key={e}>
              {i + 1}. {EXPRESSIONS[e].label} <code className="text-gray-600">{e}</code> · {NAMES[modelo]}
            </li>
          ))}
        </ol>
      </details>
    </PageShell>
  )
}
