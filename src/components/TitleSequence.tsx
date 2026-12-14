import { useEffect, useRef } from 'react'
import { useAnimate, type AnimationSequence } from 'motion/react'
import { intro, useIntroPlaying } from '../lib/intro'
import { projects } from '../../content/projects'

// A title sequence in the style of the 2012 cartoon opening, with my name as the title:
// letterboxed comic panels hard-cut past, KA-BOOM, the strip collapses into a red name
// plate, a spider drops in from the camera, the first name flies down, the surname slams
// in, two web-shots fly in from the camera's side (THWIP!), splat onto it and pull it at the camera, a held title card, then the camera rushes through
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

// The web-shots come from the viewer's side: each leaves a bottom corner thick, as if fired from just in
// front of the camera, narrows in perspective as it flies into the scene, and slaps a neat web onto the
// surname. The webs snap taut, tug the name once and then pull it hard at the camera. Geometry is
// measured when they fire (the display font is in by then), so they land right at any screen size.
const WEB_AT = 3.9 // seconds into the sequence
const STEPS = 64 // samples along the strand
const PULL_AT = 5.25 // the webs pull the name at the camera, into the rush
const PULL_FOR = 0.42
const TUG = 1.05 // the hard tug before the pull leaves the name this much closer
// the stage's scale during the pull: it takes off hard from the tug and keeps accelerating
const PULL_SCALE = Array.from({ length: 9 }, (_, k) => TUG + (6 - TUG) * (k / 8) ** 1.5)

type Pt = { x: number; y: number }

// A neat splat in unit space, like a small orb web seen face on: evenly spaced spokes and evenly spaced
// rings that sag a little between spokes.
function splatPaths() {
  const n = 12
  const ang = (k: number) => (k / n) * Math.PI * 2 - Math.PI / 2
  const pt = (a: number, r: number) => `${(Math.cos(a) * r).toFixed(3)} ${(Math.sin(a) * r).toFixed(3)}`
  const ring = (r: number) =>
    Array.from({ length: n }, (_, k) => `${k ? '' : `M${pt(ang(0), r)}`} Q${pt((ang(k) + ang(k + 1)) / 2, r * 0.9)} ${pt(ang(k + 1), r)}`).join(' ')
  return {
    spokes: Array.from({ length: n }, (_, k) => `M0 0 L${pt(ang(k), 1)}`).join(' '),
    rings: [0.3, 0.52, 0.74, 0.95].map(ring).join(' '),
  }
}
const SPLAT = splatPaths()

// Samples along the strand from o towards l, from `from` to `head` (0..1) of the way, bowed sideways by `bow` px.
// Width falls off like 1/depth from `near` to `far` px, and the braid phase advances with distance, so
// the twists bunch up as the strand recedes.
function sampleWeb(o: Pt, l: Pt, from: number, head: number, bow: number, near: number, far: number) {
  const dx = l.x - o.x
  const dy = l.y - o.y
  const len = Math.hypot(dx, dy) || 1
  const c = { x: (o.x + l.x) / 2 + (-dy / len) * bow, y: (o.y + l.y) / 2 + (dx / len) * bow }
  const at = (t: number) => ({
    x: (1 - t) ** 2 * o.x + 2 * (1 - t) * t * c.x + t * t * l.x,
    y: (1 - t) ** 2 * o.y + 2 * (1 - t) * t * c.y + t * t * l.y,
  })
  const width = (t: number) => 1 / ((1 - t) / near + t / far)
  const out: { p: Pt; n: Pt; w: number; ph: number }[] = []
  let ph = 0
  for (let k = 0; k <= STEPS; k++) {
    const t = from + ((head - from) * k) / STEPS
    const p = at(t)
    const a = at(Math.max(0, t - 0.002))
    const b = at(Math.min(1, t + 0.002))
    const tl = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const w = width(t)
    if (k) ph += (Math.hypot(p.x - out[k - 1].p.x, p.y - out[k - 1].p.y) / w) * 1.3
    out.push({ p, n: { x: -(b.y - a.y) / tl, y: (b.x - a.x) / tl }, w, ph })
  }
  return out
}

// A filled band along the samples: centred `off(ph)` widths to the side, `frac` of the width wide.
function band(samples: ReturnType<typeof sampleWeb>, off: (ph: number) => number, frac: number) {
  const side = (sign: number) =>
    samples.map(({ p, n, w, ph }) => {
      const o = (off(ph) + (sign * frac) / 2) * w
      return `${(p.x + n.x * o).toFixed(1)} ${(p.y + n.y * o).toFixed(1)}`
    })
  return `M${side(1).join(' L')} L${side(-1).reverse().join(' L')} Z`
}

// [fill, offset from the centre line (in widths, by braid phase), share of the width]
const LAYERS: [string, (ph: number) => number, number][] = [
  ['#878ea1', () => 0, 1.14], // shaded edge
  ['#eef0f5', () => 0, 1], // core
  ['rgba(184,190,206,0.85)', (ph) => 0.27 * Math.sin(ph + Math.PI), 0.13], // braid, back
  ['rgba(255,255,255,0.95)', (ph) => 0.27 * Math.sin(ph), 0.15], // braid, front
  ['#ffffff', () => -0.25, 0.09], // sheen
]
const webPaths = (samples: ReturnType<typeof sampleWeb>) => LAYERS.map(([, off, frac]) => band(samples, off, frac))

// Two web-shots, one from each bottom corner (each "hand"), the left a beat after the right.
// `land` is where it sticks, as a share of the surname's box.
const SHOTS = [
  { side: 1, land: { x: 0.62, y: 0.32 }, at: 0, thwip: { left: '70%', top: '70%', rotate: '-9deg' } },
  { side: -1, land: { x: 0.3, y: 0.38 }, at: 0.16, thwip: { left: '8%', top: '73%', rotate: '7deg' } },
]
// speed streaks ride either side of the strand, just behind its head
const STREAKS = [1.15, -1.15]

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
      // (the zoom itself is the webs pulling the name at the camera: see fireWeb)
      ['[data-stage]', { filter: ['blur(0px)', 'blur(6px)'], opacity: [1, 0] }, { duration: 0.42, at: PULL_AT, ease: [0.6, 0, 1, 1] }],
      // red flash; the hero is revealed underneath at its peak
      ['[data-flash]', { opacity: [0, 1] }, { duration: 0.1, at: FLASH }],
      [scope.current, { opacity: [1, 0] }, { duration: 0.45, at: FLASH + 0.12, ease: 'easeOut' }],
    ])
    const revealTimer = window.setTimeout(() => intro.reveal(), (FLASH + 0.08) * 1000)
    controls.then(() => intro.end())

    // the web-shots are measured and fired on their own clock, once the name has landed
    let web: { stop: () => void } | null = null
    const fireWeb = () => {
      const svg = (scope.current as HTMLElement | null)?.querySelector<SVGSVGElement>('[data-web]')
      if (!svg) return
      const box = svg.getBoundingClientRect()
      const vmin = Math.min(window.innerWidth, window.innerHeight)
      const near = vmin * 0.11
      const far = Math.max(4, box.height * 0.05)
      const FLY = 0.34
      const YANK = 0.96
      const PULL = PULL_AT - WEB_AT
      const stage = (scope.current as HTMLElement | null)?.querySelector<HTMLElement>('[data-stage]')
      const sb = (stage ?? svg).getBoundingClientRect()
      const C = { x: sb.left + sb.width / 2, y: sb.top + sb.height / 2 }
      const seq: AnimationSequence = []
      SHOTS.forEach((shot, s) => {
        const g = svg.querySelector<SVGGElement>(`[data-shot="${s}"]`)
        if (!g) return
        // from just past a bottom corner of the screen to the face of the surname
        const o = {
          x: (shot.side > 0 ? window.innerWidth + vmin * 0.06 : -vmin * 0.06) - box.left,
          y: window.innerHeight - box.top + vmin * 0.08,
        }
        const l = { x: box.width * shot.land.x, y: box.height * shot.land.y }
        const len = Math.hypot(l.x - o.x, l.y - o.y)
        const bow = -shot.side * len * 0.07 // a gentle arc, mirrored for the left hand
        const frame = (head: number, b: number) => webPaths(sampleWeb(o, l, 0, head, b, near, far))
        const heads = [0.002, 0.42, 0.7, 0.88, 1]
        // fly: the head races away from the camera, slowing on screen as it recedes
        const flight = heads.map((h) => frame(h, bow))
        // hit: the strand snaps dead straight, with no wobble, and stays that way
        const snap = [frame(1, bow), frame(1, -bow * 0.06), frame(1, 0)]
        // the pull: the name is dragged at the camera along the webs while their ends stay pinned at the
        // screen corners. The stage scales around its centre, so each frame moves the strand's origin
        // inwards and thins its near end by the same factor, to undo the zoom on that end.
        const ov = { x: o.x + box.left, y: o.y + box.top }
        const pull = PULL_SCALE.map((k) => {
          const os = { x: C.x + (ov.x - C.x) / k - box.left, y: C.y + (ov.y - C.y) / k - box.top }
          return webPaths(sampleWeb(os, l, 0, 1, 0, near / k, far))
        })
        g.querySelectorAll<SVGPathElement>('[data-layer]').forEach((path, i) => {
          path.setAttribute('d', flight[0][i])
          seq.push([path, { opacity: [0, 1] }, { duration: 0.04, at: shot.at }])
          seq.push([path, { d: flight.map((f) => f[i]) }, { duration: FLY, at: shot.at, ease: 'linear' }])
          seq.push([path, { d: snap.map((f) => f[i]) }, { duration: 0.12, at: shot.at + FLY, ease: 'easeOut' }])
          seq.push([path, { d: pull.map((f) => f[i]) }, { duration: PULL_FOR, at: PULL, ease: 'linear' }])
        })
        // speed streaks trail the head while it flies, then vanish
        g.querySelectorAll<SVGPathElement>('[data-streak]').forEach((path, i) => {
          const off = STREAKS[i]
          const d = heads.map((h) => band(sampleWeb(o, l, Math.max(0, h - 0.3), h, bow, near, far), () => off, 0.06))
          path.setAttribute('d', d[0])
          seq.push([path, { d }, { duration: FLY, at: shot.at, ease: 'linear' }])
          seq.push([path, { opacity: [0, 0.8, 0.8, 0] }, { duration: FLY + 0.06, at: shot.at, times: [0, 0.15, 0.75, 1] }])
        })
        // the splat is tilted towards the incoming strand, and the strand's fibres fan out into it
        const end = sampleWeb(o, l, 0, 1, bow, near, far)
        const from = end[Math.round(STEPS * 0.9)].p
        const theta = Math.atan2(from.y - l.y, from.x - l.x)
        const R = box.height * 0.36
        g.querySelector('[data-splat-pos]')?.setAttribute('transform', `translate(${l.x} ${l.y}) rotate(${(theta * 180) / Math.PI}) scale(${R * 0.78} ${R})`)
        const fan = g.querySelector<SVGPathElement>('[data-fan]')
        if (fan) {
          fan.setAttribute(
            'd',
            [-70, -42, -14, 14, 42, 70]
              .map((deg) => {
                const a = theta + (deg * Math.PI) / 180
                return `M${from.x.toFixed(1)} ${from.y.toFixed(1)} L${(l.x + Math.cos(a) * R * 0.6).toFixed(1)} ${(l.y + Math.sin(a) * R * 0.6).toFixed(1)}`
              })
              .join(' '),
          )
          fan.setAttribute('stroke-width', String(Math.max(1, far * 0.3)))
          seq.push([fan, { opacity: [0, 1] }, { duration: 0.12, at: shot.at + FLY - 0.02 }])
        }
        // the splat slaps on from the camera side: big and soft, then flat against the letters
        seq.push([g.querySelector('[data-splat]')!, { opacity: [0, 1, 1], scale: [2.2, 0.92, 1] }, { duration: 0.26, at: shot.at + FLY - 0.03, ease: 'easeOut' }])
        // THWIP! at the corner it fires from
        seq.push([`[data-thwip="${s}"]`, { opacity: [0, 1, 1, 0], scale: [0.3, 1.2, 1, 1.05] }, { duration: 0.6, at: shot.at, times: [0, 0.2, 0.7, 1] }])
        seq.push(['[data-stage]', { x: [0, -6 * shot.side, 3 * shot.side, 0], y: [0, 5, -2, 0] }, { duration: 0.2, at: shot.at + FLY }])
      })
      // the tug: one hard jerk towards the camera that holds, no bounce back, then the strain hums
      // through the taut webs until the pull
      seq.push(['[data-stage]', { scale: [1, TUG] }, { duration: 0.1, at: YANK, ease: [0.2, 0.9, 0.3, 1] }])
      seq.push(['[data-stage]', { x: [0, 1.5, -1.5, 1.2, -1.2, 1, -1, 0], y: [0, -1, 1, -1, 1, -0.5, 0.5, 0] }, { duration: PULL - YANK - 0.1, at: YANK + 0.1, ease: 'linear' }])
      // then the real pull: the webs reel the name in at the camera, into the rush through the web sheets
      seq.push(['[data-stage]', { scale: PULL_SCALE }, { duration: PULL_FOR, at: PULL, ease: 'linear' }])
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
          {/* the web-shots fly in from the camera's side and land on the surname, in front of the title */}
          <svg
            data-web
            aria-hidden
            className="pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible"
            style={{ filter: 'drop-shadow(0 0 0.3vmin rgba(255,255,255,0.35)) drop-shadow(0.2vmin 0.35vmin 0 rgba(0,0,0,0.5))' }}
          >
            {SHOTS.map((_, s) => (
              <g key={s} data-shot={s}>
                {STREAKS.map((_, i) => (
                  <path key={i} data-streak fill="rgba(255,255,255,0.7)" opacity={0} />
                ))}
                {LAYERS.map(([fill], k) => (
                  <path key={k} data-layer fill={fill} opacity={0} />
                ))}
                <path data-fan fill="none" stroke="rgba(240,242,248,0.9)" strokeLinecap="round" opacity={0} />
                <g data-splat-pos>
                  <g data-splat opacity={0}>
                    <path d={SPLAT.spokes} fill="none" stroke="#f3f5fa" strokeWidth={2.4} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    <path d={SPLAT.rings} fill="none" stroke="#e7eaf2" strokeWidth={1.8} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                    <circle r={0.1} fill="#f3f5fa" />
                  </g>
                </g>
              </g>
            ))}
          </svg>
        </div>

        {/* THWIP! at each corner a web-shot fires from */}
        {SHOTS.map((shot, s) => (
          <span
            key={s}
            data-thwip={s}
            className="sfx pointer-events-none absolute whitespace-nowrap text-[9vmin] opacity-0"
            style={{ left: shot.thwip.left, top: shot.thwip.top, rotate: shot.thwip.rotate }}
          >
            THWIP!
          </span>
        ))}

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
