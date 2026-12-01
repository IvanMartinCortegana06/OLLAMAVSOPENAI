import { ENDPOINTS, MISTRAL_MODEL } from "@/lib/endpoints"
import { MODERADOR_PROMPT } from "@/lib/personality"

const MISTRAL_API_KEY = process.env.MISTRAL_API_KEY ?? process.env.mistral_api_key

export async function POST(request: Request) {
  const { messages } = await request.json()

  if (!MISTRAL_API_KEY) {
    return Response.json({ error: "Falta MISTRAL_API_KEY en .env.local" }, { status: 500 })
  }

  try {
    const res = await fetch(ENDPOINTS.mistral.chat, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${MISTRAL_API_KEY}`,
      },
      body: JSON.stringify({
        model: MISTRAL_MODEL,
        messages: [{ role: "system", content: MODERADOR_PROMPT }, ...messages],
      }),
    })

    if (!res.ok) {
      return Response.json({ error: await res.text() }, { status: res.status })
    }

    const data = await res.json()
    return Response.json({ message: data.choices[0].message })
  } catch {
    return Response.json({ error: "No se pudo conectar con Mistral" }, { status: 502 })
  }
}
