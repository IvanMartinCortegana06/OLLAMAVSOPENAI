"use client"

import { useEffect, useRef } from "react"
import type { BoopFace } from "boopface/lite"
import type { Speaker } from "@/lib/debate"
import type { Expression } from "@/lib/expression"

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "boop-face": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        size?: string | number
        color?: string
        "eye-color"?: string
        "eye-style"?: string
        "head-roundness"?: string | number
        antenna?: string
        motion?: string
        "auto-sleep"?: string | number
      }
    }
  }
}

// Same robot for all three, told apart by colour and shape: OpenAI round and soft,
// Mistral square with sharp eyes, DeepSeek in between and without antenna, like a host
export const LOOKS: Record<Speaker, { color: string; eyeColor: string; roundness: number; sharp: boolean; antenna: boolean }> = {
  openai: { color: "#0f6b5c", eyeColor: "#ffffff", roundness: 100, sharp: false, antenna: true },
  mistral: { color: "#b4470f", eyeColor: "#fff3d6", roundness: 15, sharp: true, antenna: true },
  ollama: { color: "#3b4a8c", eyeColor: "#9fd3ff", roundness: 55, sharp: false, antenna: false },
}

// A cue replays its expression whenever its id changes, even if the expression is the same as before
export type Cue = { id: string; expression: Expression }

// Loops a waiting expression while busy, otherwise plays the cue it is given
export function AiAvatar({
  provider,
  busy = false,
  cue,
  size = 40,
}: {
  provider: Speaker
  busy?: boolean
  cue?: Cue
  size?: number
}) {
  const ref = useRef<BoopFace>(null)

  useEffect(() => {
    let cancelled = false
    // The web component touches window, so load it only in the browser
    import("boopface/lite").then(() => {
      const avatar = ref.current
      if (cancelled || !avatar) return
      if (busy) avatar.startWaiting()
      else if (cue) avatar.play(cue.expression)
    })
    return () => {
      cancelled = true
    }
    // The cue id is what should trigger a replay, not the object identity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, cue?.id])

  const look = LOOKS[provider]
  return (
    <boop-face
      ref={ref}
      size={size}
      color={look.color}
      eye-color={look.eyeColor}
      eye-style={look.sharp ? "sharp" : undefined}
      head-roundness={look.roundness}
      antenna={look.antenna ? undefined : "false"}
      motion="auto"
      auto-sleep="0"
      aria-hidden="true"
      className="shrink-0"
    />
  )
}
