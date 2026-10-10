"use client"

import { useEffect, useState } from "react"
import { Righteous } from "next/font/google"
import { Capacitor } from "@capacitor/core"
import { SplashScreen } from "@capacitor/splash-screen"

// Letra "chula" para la firma By Trompy (se autoaloja en el build, funciona offline)
const trompy = Righteous({ weight: "400", subsets: ["latin"], display: "swap" })

// Icono de la APK reconstruido con medicion exacta de pixeles (IoU 0.98):
// dos barras paralelas a "\" de 142x28 y dos segmentos a "/" de 85x28 con
// hueco de 28 en el centro. Lienzo del icono: 432x432. Azul medido: #62BCFF.
const AZUL = "#62BCFF"

/**
 * Sonido de montaje del logo, sintetizado con Web Audio (sin ficheros):
 *  - barrido de aire (whoosh) mientras vuelan las barras
 *  - 4 "clics" suaves, uno por barra al encajar
 *  - acorde final cuando el icono queda completo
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
    const dur = 1.05
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const bp = ctx.createBiquadFilter()
    bp.type = "bandpass"
    bp.Q.value = 1.1
    bp.frequency.setValueAtTime(220, t0)
    bp.frequency.exponentialRampToValueAtTime(2400, t0 + 0.7)
    bp.frequency.exponentialRampToValueAtTime(650, t0 + dur)
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(0.0001, t0)
    ng.gain.exponentialRampToValueAtTime(0.45, t0 + 0.25)
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    src.connect(bp)
    bp.connect(ng)
    ng.connect(master)
    src.start(t0)
    src.stop(t0 + dur)

    // 2) Clics de encaje: uno por barra (barras en t=1.1, 1.3, 1.5 y 1.7)
    ;[1.06, 1.26, 1.46, 1.66].forEach((dt, i) => {
      const t = t0 + dt
      const osc = ctx.createOscillator()
      osc.type = "triangle"
      osc.frequency.setValueAtTime(920 - i * 120, t)
      osc.frequency.exponentialRampToValueAtTime(320, t + 0.09)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.2, t + 0.008)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13)
      osc.connect(g)
      g.connect(master)
      osc.start(t)
      osc.stop(t + 0.15)
    })

    // 3) Acorde final: el icono queda montado (t=1.85)
    const tCh = t0 + 1.85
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
    }, 4200)
  } catch {
    // Sin audio: la animacion sigue funcionando en silencio
  }
}

/**
 * Intro de arranque: el icono de la APK (piezas azules) se "monta" solo,
 * con sonido, y debajo aparecen la version y la firma. La salida tambien
 * esta en CSS, por lo que si el JS fallara, el overlay desaparece igualmente.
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
    const tEnd = window.setTimeout(() => setGone(true), 3800)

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
          <svg className="logo-intro-svg" width="160" height="160" viewBox="0 0 432 432" fill="none">
            {/* Cuadrado blanco del icono */}
            <g className="logo-piece logo-piece-sq">
              <rect x="2.5" y="2.5" width="427" height="427" rx="72" fill="#ffffff" stroke="#dfe5ec" strokeWidth="5" />
            </g>
            {/* Barra paralela 1 (arriba-derecha) */}
            <g className="logo-piece logo-piece-a">
              <g transform="rotate(45 235 196)">
                <rect x="164" y="182" width="142" height="28" fill={AZUL} />
              </g>
            </g>
            {/* Barra paralela 2 (abajo-izquierda) */}
            <g className="logo-piece logo-piece-b">
              <g transform="rotate(45 195.4 235.6)">
                <rect x="124.4" y="221.6" width="142" height="28" fill={AZUL} />
              </g>
            </g>
            {/* Segmento cruzado superior */}
            <g className="logo-piece logo-piece-c">
              <g transform="rotate(-45 255.2 175.8)">
                <rect x="212.7" y="161.8" width="85" height="28" fill={AZUL} />
              </g>
            </g>
            {/* Segmento cruzado inferior */}
            <g className="logo-piece logo-piece-d">
              <g transform="rotate(-45 175.7 255.3)">
                <rect x="133.2" y="241.3" width="85" height="28" fill={AZUL} />
              </g>
            </g>
          </svg>
          <div className="logo-intro-shine" />
        </div>
        <div className="logo-intro-badge">v4.0</div>
        <div className={`logo-intro-by ${trompy.className}`}>By Trompy</div>
      </div>
    </div>
  )
}
