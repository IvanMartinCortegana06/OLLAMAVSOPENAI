import { ENDPOINTS, OLLAMA_MODEL } from "@/lib/endpoints"
import { ABASCAL_PROMPT } from "@/lib/personality"

export async function POST(request: Request) {
  const { messages } = await request.json()

  try {
    const res = await fetch(ENDPOINTS.ollama.chat, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: OLLAMA_MODEL,
        messages: [{ role: "system", content: ABASCAL_PROMPT }, ...messages],
        stream: false }),
    })

    if (!res.ok) {
      return Response.json({ error: await res.text() }, { status: res.status })
    }

    const data = await res.json()
    return Response.json({ message: data.message })
  } catch {
    return Response.json({ error: "No se pudo conectar con Ollama" }, { status: 502 })
  }
}
