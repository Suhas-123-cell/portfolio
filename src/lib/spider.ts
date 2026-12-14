import { useEffect } from 'react'

// The spider drawing used by the scroll spider (SpiderDrop).
// Left-side legs; the right side is the mirror image.
export const SPIDER_LEGS = [
  'M-4 -3 L-11 -10 L-15 -4',
  'M-4 -1 L-13 -4 L-17 2',
  'M-4 1 L-12 4 L-15 11',
  'M-4 3 L-9 9 L-10 16',
]

// The cursor is the owner's emblem, cut off below the body so it reads as a spider at 32px
// (the long lower legs vanish at that size). Crop box is in the PNG's own pixels.
const EMBLEM = '/images/spider-emblem.png'
const CROP = { x: 58, y: 23, w: 365, h: 377 }
const SIZE = 32
const OUTLINE = 1
const HOTSPOT = [16, 13] // the spider's head

let emblem: Promise<HTMLImageElement> | null = null
function loadEmblem() {
  emblem ??= new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = EMBLEM
  })
  return emblem
}

// The emblem's shape filled with one colour, centred in a SIZE×SIZE canvas.
function tinted(img: HTMLImageElement, colour: string) {
  const c = document.createElement('canvas')
  c.width = c.height = SIZE
  const g = c.getContext('2d')!
  const inner = SIZE - 2 * OUTLINE
  const s = Math.min(inner / CROP.w, inner / CROP.h)
  const w = CROP.w * s
  const h = CROP.h * s
  g.drawImage(img, CROP.x, CROP.y, CROP.w, CROP.h, (SIZE - w) / 2, (SIZE - h) / 2, w, h)
  g.globalCompositeOperation = 'source-in'
  g.fillStyle = colour
  g.fillRect(0, 0, SIZE, SIZE)
  return c
}

// A CSS cursor can't read var(), so the image is rebuilt from the suit tokens whenever the suit changes.
function cursorValue(img: HTMLImageElement) {
  const css = getComputedStyle(document.documentElement)
  const [ink, hero] = ['--ink', '--hero'].map((t) => css.getPropertyValue(t).trim())
  const out = document.createElement('canvas')
  out.width = out.height = SIZE
  const g = out.getContext('2d')!
  // an ink rim underneath keeps the spider readable over the red hero panels too
  const rim = tinted(img, ink)
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    g.drawImage(rim, dx * OUTLINE, dy * OUTLINE)
  }
  g.drawImage(tinted(img, hero), 0, 0)
  return `url("${out.toDataURL('image/png')}") ${HOTSPOT[0]} ${HOTSPOT[1]}, auto`
}

export function useSpiderCursor() {
  useEffect(() => {
    let live = true
    let img: HTMLImageElement | null = null
    const apply = () => {
      if (img) document.documentElement.style.setProperty('--spider-cursor', cursorValue(img))
    }
    // if the image can't load, the normal cursor stays
    loadEmblem()
      .then((loaded) => {
        if (!live) return
        img = loaded
        apply()
      })
      .catch(() => {})
    window.addEventListener('suitchange', apply)
    return () => {
      live = false
      window.removeEventListener('suitchange', apply)
      document.documentElement.style.removeProperty('--spider-cursor')
    }
  }, [])
}
