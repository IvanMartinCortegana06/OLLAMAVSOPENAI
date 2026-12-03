import type { Expression } from "@/lib/expression"

// Shared by the browser and /api/debate: who takes part and how they can argue
export type Debater = "openai" | "mistral"
export type Speaker = Debater | "ollama"

export const NAMES: Record<Speaker, string> = { openai: "OpenAI", mistral: "Mistral", ollama: "DeepSeek" }
export const ROLES: Record<Speaker, string> = { openai: "Participante", mistral: "Participante", ollama: "Moderadora" }

export const PERSONALITIES = {
  analitica: { label: "Analítica", description: "Divide el problema en partes y explica los supuestos de su argumento." },
  esceptica: { label: "Escéptica", description: "Cuestiona las afirmaciones, pide evidencias y busca contraejemplos." },
  pragmatica: { label: "Pragmática", description: "Propone soluciones aplicables y explica cómo llevarlas a la práctica." },
  creativa: { label: "Creativa", description: "Explora alternativas poco habituales y las ilustra con ejemplos." },
  empatica: { label: "Empática", description: "Examina cómo afectaría cada decisión a las personas implicadas." },
  estratega: { label: "Estratega", description: "Compara las consecuencias a corto y largo plazo y establece prioridades." },
  pedagogica: { label: "Pedagógica", description: "Explica las ideas con ejemplos sencillos y preguntas que ayudan a entenderlas." },
  conciliadora: { label: "Conciliadora", description: "Busca puntos en común y propone acuerdos entre posturas distintas." },
} as const

export type PersonalityId = keyof typeof PERSONALITIES
export type Profiles = Record<Debater, PersonalityId>

export function isPersonality(id: unknown): id is PersonalityId {
  return typeof id === "string" && Object.hasOwn(PERSONALITIES, id)
}

// Interventions per participant; with the synthesis that makes 5 turns
export const ROUNDS = 2
export const MAX_QUESTION = 300

// Shape the interface receives: the model writes texto and expresion, the server adds modelo and personalidad
export type Turn = { modelo: Debater; personalidad: PersonalityId; texto: string; expresion: Expression }
export type Synthesis = {
  modelo: "ollama"
  agreements: string[]
  disagreements: string[]
  openQuestion: string
  expresion: Expression
}
