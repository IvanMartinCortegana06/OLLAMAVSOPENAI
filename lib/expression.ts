// BoopFace expressions the models may pick, with when to use each (shown to the model)
export const EXPRESSIONS = {
  success: "satisfecho, triunfal",
  bounce: "eufórico, celebrando",
  "smug-bounce": "orgulloso de sí mismo",
  smug: "chulesco, sobrado",
  wink: "bromeando, guiño cómplice",
  love: "encantado, emocionado",
  angry: "indignado, furioso",
  refuse: "negándose en redondo",
  shake: "en desacuerdo, no quiere ni mirar",
  surprise: "sorprendido, escandalizado",
  wary: "receloso, desconfiado",
  think: "pensativo",
  ponder: "dudando, sopesando",
  inspect: "analizando con lupa",
  affirm: "asintiendo, de acuerdo",
  bow: "saludando, agradeciendo, disculpándose",
  failure: "abatido, derrotado",
  dizzy: "agobiado, mareado",
  sleep: "aburrido hasta dormirse",
} as const

export type Expression = keyof typeof EXPRESSIONS

export const EXPRESSION_RULE = `
Gesto del avatar:
- Termina SIEMPRE tu respuesta con una etiqueta [gesto:NOMBRE] que refleje tu emoción, eligiendo uno de:
${Object.entries(EXPRESSIONS).map(([name, use]) => `  ${name} (${use})`).join("\n")}
- Ejemplo de final: "...por eso no comparto esa conclusión. [gesto:shake]"
- La etiqueta no cuenta en el número de palabras.`

// Matches a finished tag anywhere and an unfinished one still streaming at the end
const TAG = /\s*\[gesto:\s*([\w-]*)\s*\]|\s*\[(g(e(s(t(o(:[\w-]*)?)?)?)?)?)?$/gi

// Fallback when the model forgets the tag
const KEYWORDS: [RegExp, Expression][] = [
  [/inaceptable|absurdo|en absoluto/i, "angry"],
  [/no estoy de acuerdo|discrepo|rechazo/i, "shake"],
  [/evidencia|demuestra|¿de verdad|contraejemplo/i, "wary"],
  [/sorprend|increíble/i, "surprise"],
  [/depende|matiz|por un lado/i, "ponder"],
  [/coincido|tienes razón|de acuerdo/i, "affirm"],
  [/gracias/i, "bow"],
  [/propongo|solución|podríamos/i, "success"],
]

export function stripExpression(text: string) {
  return text.replace(TAG, "").trimEnd()
}

export function pickExpression(text: string): Expression | undefined {
  const tagged = [...text.matchAll(/\[gesto:\s*([\w-]+)\s*\]/gi)].at(-1)?.[1]?.toLowerCase()
  if (tagged && tagged in EXPRESSIONS) return tagged as Expression
  return KEYWORDS.find(([re]) => re.test(text))?.[1]
}
