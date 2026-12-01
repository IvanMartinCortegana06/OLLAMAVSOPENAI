import { ENDPOINTS, OPENAI_MODEL } from "@/lib/endpoints"
import { SANCHEZ_PROMPT } from "@/lib/personality"

const OPENAI_API_KEY = process.env.OPENAI_API_KEY ?? process.env.openai_api_key

export async function POST(request: Request) {
  const { messages } = await request.json()

  if (!OPENAI_API_KEY) {
    return Response.json({ error: "Falta OPENAI_API_KEY en .env.local" }, { status: 500 })
  }

  try {
    const res = await fetch(ENDPOINTS.openai.chat, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        messages: [{ role: "system", content: SANCHEZ_PROMPT }, ...messages],
      }),
    })

    if (!res.ok) {
      return Response.json({ error: await res.text() }, { status: res.status })
    }

    const data = await res.json()
    return Response.json({ message: data.choices[0].message })
  } catch {
    return Response.json({ error: "No se pudo conectar con OpenAI" }, { status: 502 })
  }
}
