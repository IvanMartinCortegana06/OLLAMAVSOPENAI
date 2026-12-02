"use client"

import { useEffect, useRef } from "react"
import type { BoopFace } from "boopface/lite"
import type { Speaker } from "@/lib/debate"
import { pickExpression } from "@/lib/expression"

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "boop-face": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        size?: string | number
        color?: string
        "eye-color"?: string
        "auto-sleep"?: string | number
      }
    }
  }
}

// One look per AI, matching each speaker's accent colour on the card
export const LOOKS: Record<Speaker, { color: string; eyeColor: string }> = {
  openai: { color: "#0f6b5c", eyeColor: "#ffffff" },
  mistral: { color: "#b4470f", eyeColor: "#fff3d6" },
  ollama: { color: "#3b4a8c", eyeColor: "#9fd3ff" },
}

// Loops a waiting expression while busy, then reacts to the finished reply
export function AiAvatar({
  provider,
  busy = false,
  reply,
  size = 40,
}: {
  provider: Speaker
  busy?: boolean
  reply?: string
  size?: number
}) {
  const ref = useRef<BoopFace>(null)
  const reaction = busy || !reply ? undefined : pickExpression(reply)

  useEffect(() => {
    let cancelled = false
    // The web component touches window, so load it only in the browser
    import("boopface/lite").then(() => {
      const avatar = ref.current
      if (cancelled || !avatar) return
      if (busy) avatar.startWaiting()
      else if (reaction) avatar.play(reaction)
      else avatar.reset()
    })
    return () => {
      cancelled = true
    }
  }, [busy, reaction])

  const look = LOOKS[provider]
  return (
    <boop-face
      ref={ref}
      size={size}
      color={look.color}
      eye-color={look.eyeColor}
      auto-sleep="0"
      aria-hidden="true"
      className="shrink-0"
    />
  )
}
