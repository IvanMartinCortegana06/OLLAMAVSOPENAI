import { LOOKS } from "@/components/ai-avatar"

// Page frame shared by the debate and the test: blurred backdrop, then the neumorphic card on top
export function PageShell({
  title = "Debate de IA",
  subtitle,
  nav,
  children,
}: {
  title?: string
  subtitle: string
  nav?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <main className="neu-page relative min-h-screen overflow-x-clip px-4 py-8 sm:py-12">
      {/* Three slow, blurred blobs in each model's colour: a looping "video" made of CSS */}
      <div aria-hidden="true" className="backdrop">
        <span style={{ background: LOOKS.openai.color }} />
        <span style={{ background: LOOKS.mistral.color }} />
        <span style={{ background: LOOKS.ollama.color }} />
      </div>
      <div className="neu-raised relative mx-auto flex w-full max-w-3xl flex-col gap-6 rounded-3xl p-4 sm:p-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-800 sm:text-2xl">{title}</h1>
            <p className="text-sm text-gray-600">{subtitle}</p>
          </div>
          {nav}
        </header>
        {children}
      </div>
    </main>
  )
}
