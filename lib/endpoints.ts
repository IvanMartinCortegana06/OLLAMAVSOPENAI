export const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://localhost:11434"
export const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? "deepseek-r1:8b"

export const OPENAI_URL = process.env.OPENAI_URL ?? "https://api.openai.com/v1"
export const OPENAI_MODEL = process.env.OPENAI_MODEL ?? "gpt-4o-mini"

export const MISTRAL_URL = process.env.MISTRAL_URL ?? "https://api.mistral.ai/v1"
export const MISTRAL_MODEL = process.env.MISTRAL_MODEL ?? "mistral-small-latest"

export const ENDPOINTS = {
  ollama: {
    chat: `${OLLAMA_URL}/api/chat`,
    generate: `${OLLAMA_URL}/api/generate`,
    tags: `${OLLAMA_URL}/api/tags`,
  },
  openai: {
    chat: `${OPENAI_URL}/chat/completions`,
    models: `${OPENAI_URL}/models`,
  },
  mistral: {
    chat: `${MISTRAL_URL}/chat/completions`,
    models: `${MISTRAL_URL}/models`,
  },
  api: {
    ollama: "/api/ollama",
    openai: "/api/openai",
    mistral: "/api/mistral",
  },
}
