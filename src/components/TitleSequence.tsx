import { useEffect, useRef } from 'react'
import { useAnimate, type AnimationSequence } from 'motion/react'
import { intro, useIntroPlaying } from '../lib/intro'
import { projects } from '../../content/projects'

// A title sequence in the style of the 2012 cartoon opening, with my name as the title:
// letterboxed comic panels hard-cut past, KA-BOOM, the strip collapses into a red name
// plate, a spider drops in from the camera, the first name flies down, the surname slams
// in, one thick web-shot fires down from above and splats onto it, a held title card, then the camera rushes through
// web sheets into a red flash and the site is underneath.
// The spider emblem behind the name is the owner's supplied image (public/images/spider-emblem.png).

const RED = 'oklch(58% 0.22 27)'
const ROPE = 'linear-gradient(180deg, #ffffff 0%, #eef0f5 45%, #b9bdc9 100%)'

function Panel({ i, text }: { i: number; text: string }) {
  const tones = ['#f5a524', '#e86a1c', '#ffd25a', '#c9481a', '#f7b733', '#ff8a3d']
  return (
    <div
      className="relative h-full shrink-0 overflow-hidden border-x-4 border-black"
      style={{ width: `${34 + (i % 3) * 8}vw`, background: tones[i % tones.length] }}
    >
      <div className="speedlines absolute inset-0 text-black/25" />
      <div className="halftone absolute inset-0 text-black/20" />
      <span
        className="sfx absolute left-1/2 top-1/2 whitespace-nowrap text-[9vmin]"
        style={{ translate: '-50% -50%', rotate: `${i % 2 ? 7 : -8}deg` }}
      >
        {text}
      </span>
    </div>
  )
}

// The web-shot: one thick, braided web line fires down from above the top centre of the screen, lands
// on top of the first name with a sticky splat, twangs, and leaves the name hanging from it. Geometry is
// measured when it fires (the display font is in by then), so it lands right at any screen size.
const WEB_AT = 3.92 // seconds into the sequence
const STEPS = 48 // points along the strand

// A splat in unit space (radius 1): ragged spokes, three scalloped rings of silk between them.
function splatPaths() {
  const n = 12
  const rand = (k: number) => {
    const x = Math.sin(k * 12.9898 + 4.1) * 43758.5453
    return x - Math.floor(x)
  }
  const spokes = Array.from({ length: n }, (_, k) => ({ a: ((k + rand(k) * 0.45) / n) * Math.PI * 2, r: 0.6 + rand(k + 30) * 0.4 }))
  const pt = (a: number, r: number) => `${(Math.cos(a) * r).toFixed(3)} ${(Math.sin(a) * r).toFixed(3)}`
  const ring = (f: number) =>
    spokes
      .map((sp, k) => {
        const nx = spokes[(k + 1) % n]
        const mid = (sp.a + nx.a + (k === n - 1 ? Math.PI * 2 : 0)) / 2
        return `${k === 0 ? `M${pt(sp.a, sp.r * f)}` : ''} Q${pt(mid, Math.min(sp.r, nx.r) * f * 0.7)} ${pt(nx.a, nx.r * f)}`
      })
      .join(' ')
  return { spokes: spokes.map((sp) => `M0 0 L${pt(sp.a, sp.r)}`).join(' '), rings: `${ring(0.32)} ${ring(0.58)} ${ring(0.84)}` }
}
const SPLAT = splatPaths()

// The strand from o to l as a polyline: bowed sideways by `bow` px at its middle, and wound around its
// centre line by `twist` px (with phase `phase`) to draw the braided fibres.
function strand(o: { x: number; y: number }, l: { x: number; y: number }, bow: number, twist = 0, phase = 0) {
  const dx = l.x - o.x
  const dy = l.y - o.y
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  const turns = len / 46 // one twist every ~46px
  let d = ''
  for (let k = 0; k <= STEPS; k++) {
    const t = k / STEPS
    const off = bow * Math.sin(Math.PI * t) + twist * Math.sin(2 * Math.PI * turns * t + phase)
    d += `${k ? ' L' : 'M'}${(o.x + dx * t + nx * off).toFixed(1)} ${(o.y + dy * t + ny * off).toFixed(1)}`
  }
  return d
}

// [colour, width as a share of the core width, twist as a share of the core width, phase]
const FIBRES: [string, number, number, number][] = [
  ['#7f8698', 1.45, 0, 0], // shaded edge
  ['#e9ecf3', 1, 0, 0], // core
  ['rgba(255,255,255,0.95)', 0.3, 0.42, 0], // braid, front
  ['rgba(176,183,201,0.95)', 0.26, 0.42, Math.PI], // braid, back
  ['#ffffff', 0.16, 0.18, Math.PI / 2], // sheen
]

export default function TitleSequence() {
  const playing = useIntroPlaying()
  if (!playing) return null
  return <Sequence />
}

function Sequence() {
  const [scope, animate] = useAnimate()
  const skipRef = useRef<HTMLButtonElement>(null)
  const panels = [...projects.slice(0, 8).map((p) => p.sfx), 'THWIP!']

  useEffect(() => {
    // warm the 3D chunk while the intro plays, so the sky is ready at the reveal
    void import('../three/WebHero')
    document.body.style.overflow = 'hidden'
    skipRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => (e.key === 'Escape' || e.key === 'Enter') && intro.end()
    window.addEventListener('keydown', onKey)

    const snap: [number, number, number, number] = [0.9, 0, 0.1, 1]
    const hit: { ease: ('easeIn' | 'easeOut')[] } = { ease: ['easeIn', 'easeOut', 'easeOut'] }
    const FLASH = 5.65
    const controls = animate([
      // comic panels hard-cut past in the letterbox; blur only during each snap
      ['[data-track]', { x: ['0%', '-14%', '-28%', '-44%', '-62%'] }, { duration: 1.5, ease: [snap, snap, snap, snap] }],
      ['[data-track]', { filter: ['blur(0px)', 'blur(6px)', 'blur(0px)', 'blur(6px)', 'blur(0px)', 'blur(6px)', 'blur(0px)', 'blur(6px)', 'blur(0px)'] }, { duration: 1.5, at: 0 }],
      ['[data-bloom]', { opacity: [0, 1, 0], scale: [0.4, 1.6, 2.2] }, { duration: 0.4, at: 1.3 }],
      ['[data-boom]', { opacity: [0, 1], scale: [1.25, 1] }, { duration: 0.18, at: 1.45, ease: 'easeOut' }],
      ['[data-boom]', { opacity: 0 }, { duration: 0.06, at: 1.85 }],
      // the strip collapses into the name plate (clip + translate, no layout work)
      ['[data-strip]', { clipPath: ['inset(0px 0px)', 'inset(calc(18vh - 4.5vmin) calc(50vw - 17vmin))'], y: ['0vh', '-35vh'] }, { duration: 0.5, at: 1.85, ease: [0.7, 0, 0.2, 1] }],
      ['[data-plate]', { opacity: [0, 1] }, { duration: 0.15, at: 2.1 }],
      // red glow, then the spider drops in from the camera and lands with a hit
      ['[data-glow]', { opacity: [0, 0.9, 0], scale: [0.6, 1.4, 1.8] }, { duration: 0.5, at: 2.4 }],
      ['[data-spider]', { opacity: [0, 1, 1], scale: [6, 0.95, 1], filter: ['blur(16px)', 'blur(0px)', 'blur(0px)'] }, { duration: 0.4, at: 2.6, times: [0, 0.7, 1], ease: ['easeIn', 'easeOut'] }],
      // first name flies down
      ['[data-first]', { opacity: [0, 1], y: ['-45vh', '0vh'], scaleY: [3, 1], filter: ['blur(12px)', 'blur(0px)'] }, { duration: 0.3, at: 3.15, ease: 'easeIn' }],
      // surname slams in: accelerate into the screen, overshoot, settle; shake on contact
      ['[data-last]', { opacity: [0, 1, 1, 1], scale: [4, 0.94, 1.03, 1], skewX: [-6, -6, -6, -6], filter: ['blur(16px)', 'blur(0px)', 'blur(0px)', 'blur(0px)'] }, { duration: 0.32, at: 3.55, times: [0, 0.55, 0.8, 1], ...hit }],
      ['[data-stage]', { x: [0, -12, 9, -5, 3, 0], y: [0, 7, -5, 2, 0, 0] }, { duration: 0.24, at: 3.73 }],
      // hold the title card, then the camera rushes through web sheets
      ['[data-sheet]', { x: ['130vw', '-130vw'], opacity: [1, 1] }, { duration: 0.5, at: 5.2, ease: [0.5, 0, 0.9, 1] }],
      ['[data-stage]', { scale: [1, 6], filter: ['blur(0px)', 'blur(6px)'], opacity: [1, 0] }, { duration: 0.42, at: 5.25, ease: [0.6, 0, 1, 1] }],
      // red flash; the hero is revealed underneath at its peak
      ['[data-flash]', { opacity: [0, 1] }, { duration: 0.1, at: FLASH }],
      [scope.current, { opacity: [1, 0] }, { duration: 0.45, at: FLASH + 0.12, ease: 'easeOut' }],
    ])
    const revealTimer = window.setTimeout(() => intro.reveal(), (FLASH + 0.08) * 1000)
    controls.then(() => intro.end())

    // the web-shot is measured and fired on its own clock, once the name has landed
    let web: { stop: () => void } | null = null
    const fireWeb = () => {
      const root = scope.current as HTMLElement | null
      const svg = root?.querySelector<SVGSVGElement>('[data-web]')
      const first = root?.querySelector<HTMLElement>('[data-first]')
      if (!svg || !first) return
      const box = svg.getBoundingClientRect()
      const name = first.getBoundingClientRect()
      // from just above the top centre of the screen to the top of the first name
      const o = { x: window.innerWidth / 2 - box.left, y: -box.top - 40 }
      const l = { x: name.left + name.width / 2 - box.left, y: name.top - box.top + name.height * 0.02 }
      const core = Math.max(5, name.height * 0.2)
      const bow = core * 1.6
      const seq: AnimationSequence = []
      svg.querySelectorAll<SVGPathElement>('[data-fibre]').forEach((path, k) => {
        const [, w, tw, ph] = FIBRES[k]
        path.setAttribute('stroke-width', String(core * w))
        path.setAttribute('d', strand(o, l, 0, core * tw, ph))
        // fire: the strand draws itself down from the top
        seq.push([path, { strokeDashoffset: [1, 0] }, { duration: 0.2, at: 0, ease: 'easeIn' }])
        // hit: it twangs and settles taut
        const twang = [0, bow, -bow * 0.55, bow * 0.25, 0].map((b) => strand(o, l, b, core * tw, ph))
        seq.push([path, { d: twang }, { duration: 0.55, at: 0.2, ease: 'easeOut' }])
      })
      // the splat is squashed flat on the top edge of the letters, so the name stays readable under it
      svg.querySelector('[data-splat-pos]')?.setAttribute('transform', `translate(${l.x} ${l.y}) scale(${name.height * 0.85} ${name.height * 0.42})`)
      seq.push(['[data-splat]', { opacity: [0, 1, 1], scale: [0.2, 1.25, 1] }, { duration: 0.24, at: 0.18, ease: 'easeOut' }])
      seq.push(['[data-stage]', { y: [0, 7, -3, 0] }, { duration: 0.18, at: 0.2 }])
      // (start values are SVG attributes, not inline styles, so these animations can override them)
      web = animate(seq)
    }
    const webTimer = window.setTimeout(fireWeb, WEB_AT * 1000)

    return () => {
      controls.stop()
      web?.stop()
      window.clearTimeout(webTimer)
      window.clearTimeout(revealTimer)
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKey)
      // hand focus to the page once the skip button is gone (after the inert wrapper lifts)
      requestAnimationFrame(() => document.getElementById('main')?.focus({ preventScroll: true }))
    }
  }, [animate, scope])

  return (
    <div ref={scope} role="dialog" aria-modal="true" aria-label="Intro: Maddali Suhas Choudary" className="fixed inset-0 z-[90] overflow-hidden bg-black">
      <div data-stage className="absolute inset-0">
        {/* letterboxed strip of comic panels; collapses into the name plate */}
        <div data-strip className="absolute left-0 z-20 top-[calc(50%-18vh)] h-[36vh] w-screen overflow-hidden" style={{ clipPath: 'inset(0px 0px)' }}>
          <div data-track className="flex h-full" style={{ filter: 'sepia(0.35) saturate(1.3)' }}>
            {panels.map((t, i) => (
              <Panel key={i} i={i} text={t} />
            ))}
          </div>
          <div data-bloom className="absolute inset-0 opacity-0" style={{ background: 'radial-gradient(circle at 60% 50%, #fff 0%, #ffe9a8 25%, transparent 60%)' }} />
          <div data-boom className="absolute inset-0 overflow-hidden opacity-0" style={{ background: '#ffd84a' }}>
            <div className="speedlines absolute inset-0 text-[#e2401c]/50" />
            <span className="sfx absolute left-1/2 top-1/2 whitespace-nowrap text-[13vmin]" style={{ translate: '-50% -50%', rotate: '-6deg', color: '#e2401c' }}>
              KA-BOOM!
            </span>
          </div>
          <div data-plate className="absolute left-1/2 top-1/2 flex h-[9vmin] w-[34vmin] -translate-x-1/2 -translate-y-1/2 items-center justify-center opacity-0" style={{ background: RED }}>
            <span className="font-display text-[5.4vmin] leading-none tracking-[0.06em] text-white">MADDALI</span>
          </div>
        </div>

        <div data-glow className="absolute left-1/2 top-[58%] h-[60vmin] w-[90vmin] -translate-x-1/2 -translate-y-1/2 rounded-[50%] opacity-0" style={{ background: `radial-gradient(closest-side, ${RED}, transparent)` }} />

        {/* the spider emblem sits behind the name; everything below is anchored to the centre of the screen */}
        <div data-spider className="absolute left-1/2 top-[59%] -translate-x-1/2 -translate-y-1/2 opacity-0">
          <img src="/images/spider-emblem.png" alt="" draggable={false} className="h-[min(74vmin,100vw)] w-auto select-none max-md:portrait:h-[min(62vh,135vw)]" />
        </div>

        <div className="absolute left-1/2 top-[50%] -translate-x-1/2 -translate-y-1/2">
          <span
            data-first
            className="font-display absolute bottom-full left-1/2 z-20 mb-[1.2vmin] block -translate-x-1/2 text-[7vmin] leading-none text-white opacity-0"
            style={{ letterSpacing: '0.42em', paddingLeft: '0.42em', WebkitTextStroke: `0.05em ${RED}`, paintOrder: 'stroke fill' }}
          >
            SUHAS
          </span>
          <div className="relative text-[min(19vmin,17vw)]">
            <span
              data-last
              className="font-display relative block whitespace-nowrap leading-[0.9] opacity-0"
              style={{
                background: 'linear-gradient(180deg, #ffffff 0%, #ffffff 52%, #c9ccd6 53%, #f2f3f7 100%)',
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
                WebkitTextStroke: `0.035em ${RED}`,
                filter: `drop-shadow(0.05em 0.05em 0 #7a0f12) drop-shadow(0.02em 0.02em 0 ${RED})`,
              }}
            >
              CHOUDARY
            </span>
          </div>
          {/* the web-shot lands on top of the first name, in front of everything in the title */}
          <svg
            data-web
            aria-hidden
            className="pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible"
            style={{ filter: 'drop-shadow(0 0 0.35vmin rgba(255,255,255,0.45)) drop-shadow(0.2vmin 0.3vmin 0 rgba(0,0,0,0.45))' }}
          >
            {FIBRES.map(([colour], k) => (
              <path key={k} data-fibre pathLength={1} fill="none" stroke={colour} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 1" strokeDashoffset={1} />
            ))}
            <g data-splat-pos>
              <g data-splat opacity={0}>
                <path d={SPLAT.spokes} fill="none" stroke="#f3f5fa" strokeWidth={2.2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                <path d={SPLAT.rings} fill="none" stroke="rgba(236,239,246,0.9)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                <circle r={0.12} fill="#f3f5fa" />
                <circle r={0.22} fill="rgba(243,245,250,0.35)" />
              </g>
            </g>
          </svg>
        </div>

        {/* web sheets the camera flies through */}
        {[
          { top: '8%', h: '46vh', clip: 'polygon(0 50%, 100% 0, 100% 100%)' },
          { top: '40%', h: '60vh', clip: 'polygon(0 40%, 100% 0, 92% 100%)' },
          { top: '62%', h: '38vh', clip: 'polygon(0 60%, 100% 10%, 100% 90%)' },
        ].map((s, k) => (
          <div
            key={k}
            data-sheet
            className="pointer-events-none absolute left-0 z-30 w-[120vw] opacity-0"
            style={{ top: s.top, height: s.h, clipPath: s.clip, background: 'repeating-linear-gradient(172deg, rgba(255,255,255,0.95) 0 4px, transparent 4px 28px), repeating-linear-gradient(84deg, rgba(225,228,236,0.85) 0 3px, transparent 3px 70px)' }}
          />
        ))}
      </div>

      <div data-flash className="pointer-events-none absolute inset-0 opacity-0" style={{ background: RED }} />

      <button
        ref={skipRef}
        type="button"
        onClick={() => intro.end()}
        className="absolute bottom-6 right-6 border-2 border-white/70 px-4 py-2 text-sm font-semibold uppercase tracking-wider text-white/85 transition-colors hover:bg-white hover:text-black"
      >
        Skip intro
      </button>
    </div>
  )
}
