"use client"

import { useEffect, useState } from "react"
import { Capacitor } from "@capacitor/core"
import { SplashScreen } from "@capacitor/splash-screen"

// Trazos del logo oficial (public/icon.svg), en modo claro: cuadrado negro + glifo blanco.
const GLYPH_K =
  "M101.141 53H136.632C151.023 53 162.689 64.6662 162.689 79.0573V112.904H148.112V79.0573C148.112 78.7105 148.098 78.3662 148.072 78.0251L112.581 112.898C112.701 112.902 112.821 112.904 112.941 112.904H148.112V126.672H112.941C98.5504 126.672 86.5638 114.891 86.5638 100.5V66.7434H101.141V100.5C101.141 101.15 101.191 101.792 101.289 102.422L137.56 66.7816C137.255 66.7563 136.945 66.7434 136.632 66.7434H101.141V53Z"

const GLYPH_N =
  "M65.2926 124.136L14 66.7372H34.6355L64.7495 100.436V66.7372H80.1365V118.47C80.1365 126.278 70.4953 129.958 65.2926 124.136Z"

/**
 * Sonido de montaje del logo, sintetizado con Web Audio (sin ficheros):
 *  - barrido de aire (whoosh) mientras las piezas vuelan
 *  - 3 "clics" suaves, uno por pieza al encajar
 *  - acorde final cuando el logo queda completo
 * Todo programado en la misma linea de tiempo que la animacion CSS.
 */
function playAssembleSound() {
  try {
    const AC: typeof AudioContext | undefined =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    const ctx = new AC()
    const master = ctx.createGain()
    master.gain.value = 0.5
    master.connect(ctx.destination)
    const t0 = ctx.currentTime + 0.03

    // 1) Whoosh: ruido blanco por un pasa-bandas que barre hacia arriba
    const dur = 0.85
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const bp = ctx.createBiquadFilter()
    bp.type = "bandpass"
    bp.Q.value = 1.1
    bp.frequency.setValueAtTime(240, t0)
    bp.frequency.exponentialRampToValueAtTime(2600, t0 + 0.55)
    bp.frequency.exponentialRampToValueAtTime(700, t0 + dur)
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(0.0001, t0)
    ng.gain.exponentialRampToValueAtTime(0.45, t0 + 0.18)
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    src.connect(bp)
    bp.connect(ng)
    ng.connect(master)
    src.start(t0)
    src.stop(t0 + dur)

    // 2) Clics de encaje: uno por pieza (0.1+0.72, 0.38+0.72, 0.66+0.72)
    ;[0.76, 1.04, 1.32].forEach((dt, i) => {
      const t = t0 + dt
      const osc = ctx.createOscillator()
      osc.type = "triangle"
      osc.frequency.setValueAtTime(880 - i * 150, t)
      osc.frequency.exponentialRampToValueAtTime(320, t + 0.09)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.22, t + 0.008)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13)
      osc.connect(g)
      g.connect(master)
      osc.start(t)
      osc.stop(t + 0.15)
    })

    // 3) Acorde final: el logo queda montado
    const tCh = t0 + 1.5
    ;[784, 1175, 1568].forEach((f, i) => {
      const osc = ctx.createOscillator()
      osc.type = "sine"
      osc.frequency.value = f
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, tCh)
      g.gain.exponentialRampToValueAtTime(0.14 - i * 0.035, tCh + 0.03)
      g.gain.exponentialRampToValueAtTime(0.0001, tCh + 1.3)
      osc.connect(g)
      g.connect(master)
      osc.start(tCh)
      osc.stop(tCh + 1.4)
    })

    if (ctx.state === "suspended") {
      ctx
        .resume()
        .then(() => console.log("[Intro] AudioContext reanudado, sonido de arranque activo"))
        .catch((e) => console.warn("[Intro] AudioContext bloqueado (sin sonido):", e))
    } else {
      console.log("[Intro] AudioContext estado:", ctx.state)
    }
    setTimeout(() => {
      ctx.close().catch(() => {})
    }, 3500)
  } catch {
    // Sin audio: la animacion sigue funcionando en silencio
  }
}

/**
 * Intro de arranque: el logo se "monta" solo (las piezas vuelan y encajan)
 * con sonido, y se aparta dejando ver la app. La salida tambien esta en CSS,
 * por lo que si el JS fallara, el overlay desaparece igualmente.
 */
export function LogoIntro() {
  const [go, setGo] = useState(false)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    // Ocultar el splash nativo para que se vea la animacion web
    if (Capacitor.isNativePlatform()) {
      SplashScreen.hide().catch(() => {})
    }
    // Lanzar piezas + sonido en el mismo instante
    const t0 = requestAnimationFrame(() => requestAnimationFrame(() => setGo(true)))

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const tSound = window.setTimeout(() => {
      if (!reduced) playAssembleSound()
    }, 60)
    const tEnd = window.setTimeout(() => setGone(true), 3400)

    return () => {
      cancelAnimationFrame(t0)
      clearTimeout(tSound)
      clearTimeout(tEnd)
    }
  }, [])

  if (gone) return null

  return (
    <div id="logo-intro" className={`logo-intro${go ? " logo-intro--go" : ""}`} aria-hidden="true">
      <div className="logo-intro-stage">
        <div className="logo-intro-mark">
          <svg className="logo-intro-svg" width="150" height="150" viewBox="0 0 180 180" fill="none">
            <rect className="logo-piece logo-piece-bg" width="180" height="180" rx="37" fill="#000000" />
            <g style={{ transform: "scale(95%)", transformOrigin: "center" }}>
              <path className="logo-piece logo-piece-1" fill="#ffffff" d={GLYPH_K} />
              <path className="logo-piece logo-piece-2" fill="#ffffff" d={GLYPH_N} />
            </g>
          </svg>
          <div className="logo-intro-shine" />
        </div>
        <div className="logo-intro-title">Control de Jornada</div>
      </div>
    </div>
  )
}
