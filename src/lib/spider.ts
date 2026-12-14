import { useEffect } from 'react'

// The cursor and the scroll spider (SpiderDrop) are both the owner's emblem, cut off below the
// body so it reads as a spider at small sizes (the long lower legs vanish there).
// Crop box and size are in the PNG's own pixels.
export const EMBLEM = '/images/spider-emblem.png'
export const EMBLEM_SIZE = { w: 480, h: 664 }
export const CROP = { x: 58, y: 23, w: 365, h: 377 }
export const HEAD_Y = 180 // where the dragline meets the spider
const SIZE = 32 // CSS px; browsers drop custom cursors much bigger than this
const HOTSPOT = [16, 13] // the spider's head, in CSS px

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

// The cursor at `scale` device pixels per CSS px, drawn like the scroll spider: the emblem in the
// suit's hero colour with a soft ink rim (1px drop-shadows, in canvas shadows). It takes one
// pass more than the scroll spider, because the cursor sits over red buttons more often.
function drawCursor(img: HTMLImageElement, scale: number, hero: string, ink: string) {
  const px = SIZE * scale
  const shape = document.createElement('canvas')
  shape.width = shape.height = px
  const sg = shape.getContext('2d')!
  sg.imageSmoothingQuality = 'high'
  const inner = px - 2 * scale // room for the rim
  const s = Math.min(inner / CROP.w, inner / CROP.h)
  const w = CROP.w * s
  const h = CROP.h * s
  sg.drawImage(img, CROP.x, CROP.y, CROP.w, CROP.h, (px - w) / 2, (px - h) / 2, w, h)
  sg.globalCompositeOperation = 'source-in'
  sg.fillStyle = hero
  sg.fillRect(0, 0, px, px)

  const out = document.createElement('canvas')
  out.width = out.height = px
  const g = out.getContext('2d')!
  g.shadowColor = ink
  g.shadowBlur = scale // a CSS 1px blur radius
  for (let i = 0; i < 3; i++) g.drawImage(shape, 0, 0)
  return out.toDataURL('image/png')
}

// image-set() lets a 2x/3x bitmap show at 32 CSS px, so the cursor is sharp on retina screens.
let setFn: string | null | undefined
function imageSetFn() {
  if (setFn === undefined) {
    const test = (fn: string) => CSS.supports('cursor', `${fn}(url("a.png") 1x, url("b.png") 2x) 1 1, auto`)
    setFn = ['image-set', '-webkit-image-set'].find(test) ?? null
  }
  return setFn
}

// A CSS cursor can't read var(), so the image is rebuilt from the suit tokens whenever the suit changes.
function cursorValue(img: HTMLImageElement) {
  const css = getComputedStyle(document.documentElement)
  const [ink, hero] = ['--ink', '--hero'].map((t) => css.getPropertyValue(t).trim())
  const hotspot = `${HOTSPOT[0]} ${HOTSPOT[1]}`
  const fn = imageSetFn()
  const hi = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1)))
  if (!fn) return `url("${drawCursor(img, 1, hero, ink)}") ${hotspot}, auto`
  const set = `${fn}(url("${drawCursor(img, 1, hero, ink)}") 1x, url("${drawCursor(img, hi, hero, ink)}") ${hi}x)`
  return `${set} ${hotspot}, auto`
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
