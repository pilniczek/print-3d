import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { FONT, GRID, sheetGeometry, sheetSvg, titleBlockSvg } from "../../tools/sheet.mjs"

export const SHEET_UNITS_PER_KEY_UNIT = 2
const OUTLINE = 2.5 / SHEET_UNITS_PER_KEY_UNIT
const DETAIL = 2 / SHEET_UNITS_PER_KEY_UNIT
const BOW_CENTER = [62, 60]
export const BLADE_TIP = [288, 70]
export const BLADE_END = 312
export const BLADE_AXIS = 58
export const COLLAR_FACE = 120
export const BLADE_ROOT_X = 138
const CUT_DEPTH = 92
const HEAD_WIDTH = 150
const KEY_LENGTH = 350
export const HOLE_ABOVE_CENTER = 30
export const TEXT_BELOW_CENTER = 15
export const TEXT_FONT = 28
export const TEXT_FONT_FAMILY = "Tahoma, Verdana, sans-serif"
const GAP = 50
const FRAME_GAP = 150
const ROW_GAP = 100
const COLUMNS = 2
const PROPERTY_FONT = 28
const PROPERTY_LINE_HEIGHT = 45
const MONOSPACE_ADVANCE = 0.6
export const CAP_HEIGHT = 0.73
export const GROOVE = { from: 150, to: 286, at: 54 }

const BOW_EXTENT = {
  round: { minU: 10, maxU: 112, minV: 9, maxV: 111 },
  hexagon: { minU: 12, maxU: 112, minV: 10, maxV: 110 },
  diamond: { minU: 10, maxU: 114, minV: 8, maxV: 112 },
  clover: { minU: 13, maxU: 111, minV: 10, maxV: 110 },
  shield: { minU: 12, maxU: 112, minV: 12, maxV: 112 },
}

const PROPERTY_NAMES = {
  color: {
    red: "červená barva",
    grey: "šedá barva",
    yellow: "žlutá barva",
    green: "zelená barva",
    blue: "modrá barva",
  },
  bow: {
    round: "kulatá hlava",
    hexagon: "šestiúhelníková hlava",
    diamond: "kosočtvercová hlava",
    clover: "čtyřlístková hlava",
    shield: "štítová hlava",
  },
  hole: {
    circle: "kruhový otvor",
    triangle: "trojúhelníkový otvor",
    heart: "srdcový otvor",
    star: "hvězdicový otvor",
    square: "čtvercový otvor",
  },
  cuts: {
    scallop: "obloučkové zuby",
    castle: "hranaté zuby",
    stairs: "schodovité zuby",
    zigzag: "pilovité zuby",
    wave: "vlnité zuby",
  },
}

const round = (x) => Math.round(x * 10) / 10
const pointList = (points) => points.map((p) => p.map(round).join(",")).join(" ")

function regularPolygon(cx, cy, r, n, rotation = 0) {
  return Array.from({ length: n }, (_, i) => {
    const a = rotation + (2 * Math.PI * i) / n
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  })
}

const BOW_HALF_WIDTH = 50
const CLOVER_LEAF = 25

const stretchAcross = (points, halfWidth) => {
  const current = Math.max(...points.map(([, y]) => Math.abs(y - BOW_CENTER[1])))
  return points.map(([x, y]) => [x, BOW_CENTER[1] + ((y - BOW_CENTER[1]) * halfWidth) / current])
}

const BOWS = {
  round: () => `<circle cx="61" cy="60" r="${BOW_HALF_WIDTH + 1}"/>`,
  hexagon: () =>
    `<polygon points="${pointList(stretchAcross(regularPolygon(62, 60, 50, 6), BOW_HALF_WIDTH))}"/>`,
  diamond: () => `<polygon points="62,8 114,60 62,112 10,60"/>`,
  clover: () => {
    const across = BOW_HALF_WIDTH - CLOVER_LEAF
    return [
      [0, -across],
      [0, across],
      [-24, 0],
      [24, 0],
    ]
      .map(([dx, dy]) => `<circle cx="${62 + dx}" cy="${60 + dy}" r="${CLOVER_LEAF}"/>`)
      .concat(`<circle cx="62" cy="60" r="26"/>`)
      .join("")
  },
  shield: () => {
    const flat = 112 - 2 * BOW_HALF_WIDTH
    return `<path d="M${flat},${flat + 10} V102 Q${flat},112 ${flat + 10},112 H58 Q96,112 112,62 Q96,${flat} 58,${flat} H${flat + 10} Q${flat},${flat} ${flat},${flat + 10} Z"/>`
  },
}

function star(cx, cy) {
  return Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? 16 : 7
    const a = -Math.PI / 2 + (Math.PI * i) / 5
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  })
}

export const HOLES = {
  circle: ([x, y]) => `<circle cx="${x}" cy="${y}" r="13"/>`,
  square: ([x, y]) => `<rect x="${x - 12}" y="${y - 12}" width="24" height="24"/>`,
  triangle: ([x, y]) =>
    `<polygon points="${pointList(regularPolygon(x, y + 2, 16, 3, -Math.PI / 2))}"/>`,
  star: ([x, y]) => `<polygon points="${pointList(star(x, y))}"/>`,
  heart: ([x, y]) =>
    `<path d="M${x},${y + 14} C${x - 22},${y} ${x - 14},${y - 16} ${x},${y - 6} C${x + 14},${y - 16} ${x + 22},${y} ${x},${y + 14} Z"/>`,
}

const lineTo = (points) => points.map((p) => `L${p.map(round).join(",")}`).join(" ")

const CUTS = {
  wave: (x0, x1, base) =>
    lineTo(
      Array.from({ length: 61 }, (_, i) => [
        x0 - ((x0 - x1) * i) / 60,
        base + (CUT_DEPTH - base) * (0.5 - 0.5 * Math.cos((2 * Math.PI * 4 * i) / 60)),
      ]),
    ),
  zigzag: (x0, x1, base) =>
    lineTo(
      Array.from({ length: 7 }, (_, i) => [x0 - ((x0 - x1) / 6) * i, i % 2 ? CUT_DEPTH : base]),
    ),
  castle: (x0, x1, base) => {
    const w = (x0 - x1) / 7
    return lineTo(
      Array.from({ length: 7 }, (_, i) => {
        const y = i % 2 ? base + 4 : CUT_DEPTH
        return [
          [x0 - w * i, y],
          [x0 - w * (i + 1), y],
        ]
      }).flat(),
    )
  },
  scallop: (x0, x1, base) => {
    const w = (x0 - x1) / 5
    return Array.from(
      { length: 5 },
      (_, i) => `A${round(w / 2)},${CUT_DEPTH - base} 0 0,1 ${round(x0 - w * (i + 1))},${base}`,
    ).join(" ")
  },
  stairs: (x0, x1, base) => {
    const w = (x0 - x1) / 5
    return lineTo(
      Array.from({ length: 5 }, (_, i) => {
        const y = base + ((CUT_DEPTH - base) * (i + 1)) / 5
        return [
          [x0 - w * i, y],
          [x0 - w * (i + 1), y],
        ]
      }).flat(),
    )
  },
}

export function head(bow) {
  const extent = BOW_EXTENT[bow]
  const anchor = extent.maxU
  const scaleU = (anchor - (BLADE_END - KEY_LENGTH)) / (anchor - extent.minU)
  const scaleV = HEAD_WIDTH / (extent.maxV - extent.minV)
  const grow = ([u, v]) => [
    anchor + (u - anchor) * scaleU,
    BOW_CENTER[1] + (v - BOW_CENTER[1]) * scaleV,
  ]
  const [minU, minV] = grow([extent.minU, extent.minV])
  const [, maxV] = grow([extent.maxU, extent.maxV])
  const [centerU] = grow(BOW_CENTER)
  const fixed = (x) => round(x * 1000) / 1000
  return {
    grow,
    maxU: anchor,
    strokeScale: Math.sqrt(scaleU * scaleV),
    minU,
    minV,
    maxV,
    centerU,
    centerV: (minV + maxV) / 2,
    transform: `translate(${anchor} ${BOW_CENTER[1]}) scale(${fixed(scaleU)} ${fixed(scaleV)}) translate(${-anchor} ${-BOW_CENTER[1]})`,
  }
}

export function keyPieces(key) {
  const [tipX, base] = BLADE_TIP
  return {
    blade: `<path d="M104,46 H294 L${BLADE_END},${BLADE_AXIS} L298,70 L${tipX},${base} ${CUTS[key.cuts](tipX, BLADE_ROOT_X, base)} L${BLADE_ROOT_X},${base} L104,74 Z"/>`,
    collar: `<rect x="98" y="40" width="${COLLAR_FACE - 98}" height="40" rx="4"/>`,
    bow: BOWS[key.bow](),
    head: head(key.bow),
  }
}

function keyShapes(key, outlineWidth) {
  const { blade, collar, bow, head: h } = keyPieces(key)
  const stroke = (width) =>
    outlineWidth ? ` stroke-width="${round((width / h.strokeScale) * 100) / 100}"` : ""
  return `${blade}${collar}<g transform="${h.transform}"${stroke(outlineWidth)}>${bow}</g>`
}

export function headMarks(part) {
  const h = head(part.bow)
  return {
    holeCenter: [h.centerU - HOLE_ABOVE_CENTER, h.centerV],
    textAt: [h.centerU + TEXT_BELOW_CENTER, h.centerV],
  }
}

function keyView(part, x, y) {
  const h = head(part.bow)
  const box = {
    x: h.minU - 10,
    y: h.minV - 10,
    w: BLADE_END - h.minU + 20,
    h: h.maxV - h.minV + 20,
  }
  const { holeCenter, textAt } = headMarks(part)
  return `  <g id="${part.id}-top-view" transform="translate(${x} ${y}) rotate(90) scale(${SHEET_UNITS_PER_KEY_UNIT})" fill="none" stroke="#fff" stroke-linejoin="round">
    <mask id="${part.id}-outside" maskUnits="userSpaceOnUse" x="${round(box.x)}" y="${round(box.y)}" width="${round(box.w)}" height="${round(box.h)}">
      <rect x="${round(box.x)}" y="${round(box.y)}" width="${round(box.w)}" height="${round(box.h)}" fill="#fff"/>
      <g fill="#000" stroke="none">${keyShapes(part)}</g>
    </mask>
    <g mask="url(#${part.id}-outside)" stroke-width="${2 * OUTLINE}">${keyShapes(part, 2 * OUTLINE)}</g>
    <g stroke-width="${OUTLINE}" transform="rotate(-90 ${holeCenter.map(round).join(" ")})">${HOLES[part.hole](holeCenter.map(round))}</g>
    <path d="M${GROOVE.from},${GROOVE.at} H${GROOVE.to}" stroke-width="${DETAIL}"/>
    <text transform="translate(${round(textAt[0])} ${textAt[1]}) rotate(-90)" y="${round((TEXT_FONT * CAP_HEIGHT) / 2)}" fill="#fff" stroke="none" text-anchor="middle" font-family="${TEXT_FONT_FAMILY}" font-size="${TEXT_FONT}">${part.text}</text>
  </g>
`
}

function keyBox(part) {
  const h = head(part.bow)
  const s = SHEET_UNITS_PER_KEY_UNIT
  return { width: (h.maxV - h.minV) * s, height: (BLADE_END - h.minU) * s, h }
}

const listWidth = (part) =>
  Math.max(...propertyLines(part).map((line) => line.length)) * MONOSPACE_ADVANCE * PROPERTY_FONT

function layout(parts, sheet) {
  const s = SHEET_UNITS_PER_KEY_UNIT
  const left = sheet.gridX + FRAME_GAP
  const right = sheet.frameX + sheet.frameW - FRAME_GAP
  const columns = Array.from({ length: COLUMNS }, (_, c) =>
    parts.filter((_, i) => i % COLUMNS === c),
  )
  const span = (part) => keyBox(part).width + listWidth(part)
  const snap = (origin, step) => (v) => origin + step((v - origin) / GRID) * GRID
  const lastLeft = snap(
    sheet.gridX,
    Math.floor,
  )(right - Math.max(...columns[COLUMNS - 1].map(span)))
  const firstRight = left + Math.max(...columns[0].map(span))
  if (firstRight + GAP > lastLeft)
    throw new Error(`Columns overlap by ${round(firstRight + GAP - lastLeft)}`)
  const columnLeft = [left, lastLeft]
  const places = []
  let top = sheet.gridY + FRAME_GAP
  let bottom = top
  for (let r = 0; r * COLUMNS < parts.length; r++) {
    const row = parts.slice(r * COLUMNS, (r + 1) * COLUMNS)
    const headHeight = Math.max(
      ...row.map((part) => (head(part.bow).maxU - head(part.bow).minU) * s),
    )
    row.forEach((part, c) => {
      const box = keyBox(part)
      const keyLeft = columnLeft[c]
      places.push({
        x: keyLeft + box.h.maxV * s,
        y: top - box.h.minU * s,
        properties: {
          x: keyLeft + box.width,
          y: top + headHeight + GAP + PROPERTY_FONT * CAP_HEIGHT,
        },
      })
    })
    bottom = top + Math.max(...row.map((part) => keyBox(part).height))
    top = snap(sheet.gridY, Math.ceil)(bottom + ROW_GAP)
  }
  const floor = sheet.frameY + sheet.frameH - FRAME_GAP
  if (bottom > floor) throw new Error(`Keys overflow the bottom gap by ${round(bottom - floor)}`)
  return places
}

function propertyLines(part) {
  return ["color", "bow", "hole", "cuts"]
    .map((property) => PROPERTY_NAMES[property][part[property]])
    .concat(`nápis ${part.text}`)
    .map((line) => `• ${line}`)
}

function partSvg(part, place) {
  const { x, y } = place.properties
  const lines = propertyLines(part)
    .map((line, i) => `<tspan x="${round(x)}" dy="${i ? PROPERTY_LINE_HEIGHT : 0}">${line}</tspan>`)
    .join("")
  return `${keyView(part, round(place.x), round(place.y))}
  <g id="${part.id}-labels" fill="#fff" font-family="${FONT}">
    <text x="${round(x)}" y="${round(y)}" font-size="${PROPERTY_FONT}">${lines}</text>
  </g>
`
}

function build(drawingPath) {
  const drawing = JSON.parse(fs.readFileSync(drawingPath, "utf8"))
  const sheet = sheetGeometry(drawing.paper)
  const places = layout(drawing.parts, sheet)
  const body = drawing.parts.map((part, i) => partSvg(part, places[i])).join("\n")
  const out = path.join(path.dirname(drawingPath), drawing.output)
  fs.writeFileSync(
    out,
    `${sheetSvg(sheet)}${body}\n${titleBlockSvg(sheet, drawing.titleBlock)}</svg>\n`,
  )
  console.log(`${out}: ${drawing.parts.map((p) => p.id).join(", ")}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) build(process.argv[2])
