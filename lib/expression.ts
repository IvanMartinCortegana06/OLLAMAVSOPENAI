// The 28 BoopFace states, with the Spanish label shown in the UI and when to use each (shown to the model)
export const EXPRESSIONS = {
  idle: { label: "Reposo", use: "neutral, sin emoción especial" },
  bored: { label: "Aburrido", use: "el tema o el rival le aburren" },
  "waiting-spin": { label: "Espera · giro", use: "esperando a que el otro concrete" },
  "waiting-wrap": { label: "Espera · vuelta", use: "dándole vueltas a algo pendiente" },
  "waiting-wave": { label: "Espera · ola", use: "esperando con paciencia una respuesta" },
  input: { label: "Escribiendo", use: "tomando notas, preparando una réplica" },
  affirm: { label: "Asentir", use: "de acuerdo, acepta un argumento" },
  success: { label: "Éxito", use: "satisfecho, cree haber ganado el punto" },
  failure: { label: "Fallo", use: "abatido, reconoce que su argumento flojea" },
  wary: { label: "Recelo", use: "desconfiado, pone en duda una afirmación" },
  inspect: { label: "Examinar", use: "analiza con lupa un dato o argumento" },
  observe: { label: "Observar", use: "mira de cerca, presta mucha atención" },
  think: { label: "Pensar", use: "pensativo antes de responder" },
  ponder: { label: "Cavilar", use: "dudando, sopesando pros y contras" },
  bow: { label: "Reverencia", use: "saluda, agradece o se disculpa" },
  angry: { label: "Enfado", use: "indignado, furioso" },
  refuse: { label: "Negar", use: "se niega en redondo" },
  shake: { label: "Apartar la vista", use: "en desacuerdo, no quiere ni mirar" },
  surprise: { label: "Sorpresa", use: "sorprendido, escandalizado" },
  love: { label: "Amor", use: "encantado, le entusiasma una idea" },
  wink: { label: "Guiño", use: "bromea, guiño cómplice" },
  smug: { label: "Presumido", use: "chulesco, sobrado" },
  bounce: { label: "Rebote", use: "eufórico, celebrando" },
  "smug-bounce": { label: "Rebote presumido", use: "orgulloso de sí mismo" },
  dizzy: { label: "Mareo", use: "agobiado por demasiada información" },
  random: { label: "Azar", use: "lo deja a la suerte, no hay forma de saberlo" },
  sleep: { label: "Dormir", use: "aburrido hasta dormirse" },
  wake: { label: "Despertar", use: "se espabila ante un argumento nuevo" },
} as const

export type Expression = keyof typeof EXPRESSIONS

export function isExpression(value: unknown): value is Expression {
  return typeof value === "string" && Object.hasOwn(EXPRESSIONS, value)
}

export const EXPRESSION_RULE = `
Formato de respuesta: devuelve SOLO un objeto JSON {"texto": "...", "expresion": "..."}.
- texto: tu intervención.
- expresion: el gesto de tu avatar que mejor refleje lo que acabas de decir, uno de:
${Object.entries(EXPRESSIONS)
  .map(([name, e]) => `  ${name} (${e.use})`)
  .join("\n")}`

// Server-side validation: keeps the text and falls back to idle for a missing or unknown expression
export function parseReply(raw: string): { texto: string; expresion: Expression } {
  let data: { texto?: unknown; expresion?: unknown } | null = null
  try {
    data = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1))
  } catch {}
  const texto = typeof data?.texto === "string" && data.texto.trim() ? data.texto.trim() : raw.trim()
  const expresion = typeof data?.expresion === "string" ? data.expresion.trim().toLowerCase() : ""
  return { texto, expresion: isExpression(expresion) ? expresion : "idle" }
}
