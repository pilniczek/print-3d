import {
  CAP_HEIGHT,
  HOLES,
  SHEET_UNITS_PER_KEY_UNIT,
  TEXT_FONT,
  headMarks,
  keyPieces,
} from "./keys.mjs"

export const MM_PER_KEY_UNIT = SHEET_UNITS_PER_KEY_UNIT / 10
export const KEY_THICKNESS = 2
const ENGRAVE_DEPTH = 0.5
const CURVE_STEPS = 16
const CIRCLE_STEPS = 96

const attrs = (el) =>
  Object.fromEntries([...el.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]))
const nums = (s) => (s.match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number)

function bezier(points, steps = CURVE_STEPS) {
  const at = (t) => {
    let ps = points
    while (ps.length > 1)
      ps = ps
        .slice(1)
        .map((p, i) => [ps[i][0] + (p[0] - ps[i][0]) * t, ps[i][1] + (p[1] - ps[i][1]) * t])
    return ps[0]
  }
  return Array.from({ length: steps }, (_, i) => at((i + 1) / steps))
}

function arc([x1, y1], rx, ry, large, sweep, [x2, y2]) {
  const dx = (x1 - x2) / 2
  const dy = (y1 - y2) / 2
  const scale = Math.max(1, Math.sqrt(dx ** 2 / rx ** 2 + dy ** 2 / ry ** 2))
  rx *= scale
  ry *= scale
  const sign = large === sweep ? -1 : 1
  const factor =
    sign *
    Math.sqrt(
      Math.max(
        0,
        (rx ** 2 * ry ** 2 - rx ** 2 * dy ** 2 - ry ** 2 * dx ** 2) /
          (rx ** 2 * dy ** 2 + ry ** 2 * dx ** 2),
      ),
    )
  const cx = (factor * rx * dy) / ry + (x1 + x2) / 2
  const cy = (-factor * ry * dx) / rx + (y1 + y2) / 2
  const angle = (x, y) => Math.atan2((y - cy) / ry, (x - cx) / rx)
  const start = angle(x1, y1)
  let delta = angle(x2, y2) - start
  if (sweep && delta < 0) delta += 2 * Math.PI
  if (!sweep && delta > 0) delta -= 2 * Math.PI
  return Array.from({ length: CURVE_STEPS }, (_, i) => {
    const a = start + (delta * (i + 1)) / CURVE_STEPS
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]
  })
}

function pathContours(d) {
  const contours = []
  let current = []
  let pen = [0, 0]
  for (const [, cmd, args] of d.matchAll(/([MLHVQCAZ])([^MLHVQCAZ]*)/g)) {
    const n = nums(args)
    if (cmd === "M") {
      if (current.length) contours.push(current)
      pen = [n[0], n[1]]
      current = [pen]
    } else if (cmd === "L") {
      for (let i = 0; i < n.length; i += 2) current.push((pen = [n[i], n[i + 1]]))
    } else if (cmd === "H") current.push((pen = [n[0], pen[1]]))
    else if (cmd === "V") current.push((pen = [pen[0], n[0]]))
    else if (cmd === "Q") {
      current.push(...bezier([pen, [n[0], n[1]], [n[2], n[3]]]))
      pen = [n[2], n[3]]
    } else if (cmd === "C") {
      current.push(...bezier([pen, [n[0], n[1]], [n[2], n[3]], [n[4], n[5]]]))
      pen = [n[4], n[5]]
    } else if (cmd === "A") {
      for (let i = 0; i < n.length; i += 7) {
        const end = [n[i + 5], n[i + 6]]
        current.push(...arc(pen, n[i], n[i + 1], n[i + 3], n[i + 4], end))
        pen = end
      }
    } else if (cmd === "Z") {
      contours.push(current)
      current = []
    }
  }
  if (current.length) contours.push(current)
  return contours
}

export const circle = (cx, cy, r) =>
  Array.from({ length: CIRCLE_STEPS }, (_, i) => {
    const a = (2 * Math.PI * i) / CIRCLE_STEPS
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  })

export function roundedRect(x, y, w, h, r) {
  if (!r)
    return [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ]
  const corner = (cx, cy, from) =>
    Array.from({ length: CURVE_STEPS + 1 }, (_, i) => {
      const a = from + (Math.PI / 2) * (i / CURVE_STEPS)
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
    })
  return [
    ...corner(x + w - r, y + r, -Math.PI / 2),
    ...corner(x + w - r, y + h - r, 0),
    ...corner(x + r, y + h - r, Math.PI / 2),
    ...corner(x + r, y + r, Math.PI),
  ]
}

export function svgContours(svg) {
  return [...svg.matchAll(/<(circle|rect|polygon|path)\b[^>]*>/g)].flatMap(([el, tag]) => {
    const a = attrs(el)
    if (tag === "circle") return [circle(+a.cx, +a.cy, +a.r)]
    if (tag === "rect") return [roundedRect(+a.x, +a.y, +a.width, +a.height, +(a.rx || 0))]
    if (tag === "polygon") {
      const n = nums(a.points)
      return [Array.from({ length: n.length / 2 }, (_, i) => [n[2 * i], n[2 * i + 1]])]
    }
    return pathContours(a.d)
  })
}

export const mapContours = (contours, f) => contours.map((c) => c.map(f))

export function rotateAround([cx, cy], degrees) {
  const r = (degrees * Math.PI) / 180
  return ([x, y]) => [
    cx + (x - cx) * Math.cos(r) - (y - cy) * Math.sin(r),
    cy + (x - cx) * Math.sin(r) + (y - cy) * Math.cos(r),
  ]
}

function opentypeContours(font, text, [u, v]) {
  const width = font.getAdvanceWidth(text, TEXT_FONT)
  const dx = -width / 2
  const dy = (TEXT_FONT * CAP_HEIGHT) / 2
  const contours = []
  let current = []
  let pen = [0, 0]
  for (const c of font.getPath(text, 0, 0, TEXT_FONT).commands) {
    if (c.type === "M") {
      if (current.length) contours.push(current)
      current = [(pen = [c.x, c.y])]
    } else if (c.type === "L") current.push((pen = [c.x, c.y]))
    else if (c.type === "Q") {
      current.push(...bezier([pen, [c.x1, c.y1], [c.x, c.y]]))
      pen = [c.x, c.y]
    } else if (c.type === "C") {
      current.push(...bezier([pen, [c.x1, c.y1], [c.x2, c.y2], [c.x, c.y]]))
      pen = [c.x, c.y]
    } else if (c.type === "Z") {
      if (current.length) contours.push(current)
      current = []
    }
  }
  if (current.length) contours.push(current)
  return mapContours(contours, ([x, y]) => [u + (y + dy), v - (x + dx)])
}

export function stlBinary(mesh) {
  const { vertProperties: vp, triVerts: tv, numProp } = mesh
  const count = tv.length / 3
  const buf = Buffer.alloc(84 + count * 50)
  buf.write("key", 0)
  buf.writeUInt32LE(count, 80)
  for (let t = 0; t < count; t++) {
    const p = [0, 1, 2].map((k) => [0, 1, 2].map((j) => vp[tv[3 * t + k] * numProp + j]))
    const a = p[1].map((x, j) => x - p[0][j])
    const b = p[2].map((x, j) => x - p[0][j])
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    const len = Math.hypot(...n) || 1
    const o = 84 + t * 50
    n.forEach((x, j) => buf.writeFloatLE(x / len, o + 4 * j))
    p.flat().forEach((x, j) => buf.writeFloatLE(x, o + 12 + 4 * j))
  }
  return buf
}

export function keySolid(CrossSection, part, font) {
  const toMm = (contours) =>
    mapContours(contours, ([u, v]) => [-v * MM_PER_KEY_UNIT, -u * MM_PER_KEY_UNIT])
  const section = (contours) => new CrossSection(toMm(contours), "EvenOdd")
  const { blade, collar, bow, head } = keyPieces(part)
  const { holeCenter, textAt } = headMarks(part)
  const outline = [
    svgContours(blade),
    svgContours(collar),
    ...svgContours(bow).map((c) => [c.map(head.grow)]),
  ]
    .map(section)
    .reduce((a, b) => a.add(b))
  const hole = section(
    mapContours(svgContours(HOLES[part.hole](holeCenter)), rotateAround(holeCenter, -90)),
  )
  const text = section(opentypeContours(font, part.text, textAt))
  const body = outline.subtract(hole).extrude(KEY_THICKNESS)
  const engraving = text.extrude(ENGRAVE_DEPTH + 1).translate([0, 0, KEY_THICKNESS - ENGRAVE_DEPTH])
  return body.subtract(engraving)
}
