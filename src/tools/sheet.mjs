import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const TOOLS_DIR = path.dirname(fileURLToPath(import.meta.url))

export const UNITS_PER_MM = 10
export const GRID = 50

const RULER_STRIP = 150
const RULER_LENGTH_MM = 200
const RULER_ZERO_ABOVE_FRAME = 50
export const FONT = "'Courier New', Courier, monospace"

const round = (x) => Math.round(x * 10) / 10

const PAPERS = {
  A2: {
    paper: [594, 420],
    frame: [580, 410],
    outerGap: 2 * GRID,
    titleBlock: { file: "title-block-a2.svg", width: 1400, height: 500 },
  },
  A4: {
    paper: [210, 297],
    frame: [200, 290],
    outerGap: GRID,
    titleBlock: { file: "title-block-a4.svg", width: 900, height: 300 },
  },
}

export function sheetGeometry(paperName) {
  const spec = PAPERS[paperName]
  if (!spec)
    throw new Error(
      `Unknown paper "${paperName}", expected one of ${Object.keys(PAPERS).join(", ")}`,
    )
  const [width, height] = spec.paper.map((mm) => mm * UNITS_PER_MM)
  const [frameW, frameH] = spec.frame.map((mm) => mm * UNITS_PER_MM)
  const frameX = (width - frameW) / 2
  const frameY = (height - frameH) / 2
  return {
    paperName,
    width,
    height,
    frameX,
    frameY,
    frameW,
    frameH,
    gridX: frameX + RULER_STRIP,
    gridY: frameY,
    outerGap: spec.outerGap,
    titleBlockFile: spec.titleBlock.file,
    titleBlockX: frameX + frameW - spec.titleBlock.width,
    titleBlockY: frameY + frameH - spec.titleBlock.height,
  }
}

function ruler(g) {
  const x = g.gridX
  const zero = g.frameY + g.frameH - RULER_ZERO_ABOVE_FRAME
  const ticks = { cm: [], half: [], mm: [] }
  const numbers = []
  for (let i = 0; i <= RULER_LENGTH_MM; i++) {
    const y = zero - i * UNITS_PER_MM
    const kind = i % 10 === 0 ? "cm" : i % 5 === 0 ? "half" : "mm"
    const length = { cm: 60, half: 35, mm: 20 }[kind]
    ticks[kind].push(`M${x} ${y} H${x - length}`)
    if (kind === "cm") numbers.push(`      <text x="${x - 75}" y="${y + 14}">${i / 10}</text>`)
  }
  const labelY = zero - RULER_LENGTH_MM * UNITS_PER_MM - 60
  return `  <g id="ruler" fill="none" stroke="#fff">
    <path d="M${x} ${g.frameY} V${g.frameY + g.frameH}" stroke-width="5"/>
    <path d="${ticks.mm.join(" ")}" stroke-width="2"/>
    <path d="${ticks.half.join(" ")}" stroke-width="3.5"/>
    <path d="${ticks.cm.join(" ")}" stroke-width="5"/>
    <g fill="#fff" stroke="none" font-family="${FONT}" font-size="40" text-anchor="end">
${numbers.join("\n")}
      <text x="${g.frameX + RULER_STRIP / 2}" y="${labelY}" font-size="35" text-anchor="middle">[CM]</text>
    </g>
  </g>
`
}

export function sheetSvg(g) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${g.width / UNITS_PER_MM}mm" height="${g.height / UNITS_PER_MM}mm" viewBox="0 0 ${g.width} ${g.height}">
  <defs>
    <pattern id="grid" width="${GRID}" height="${GRID}" patternUnits="userSpaceOnUse" x="${g.gridX}" y="${g.gridY}">
      <path d="M${GRID} 0 L0 0 L0 ${GRID}" fill="none" stroke="#6f8fbf" stroke-width="2"/>
    </pattern>
    <marker id="arrow" viewBox="0 0 10 6" refX="10" refY="3" markerWidth="30" markerHeight="18" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
      <path d="M0 0 L10 3 L0 6 Z" fill="#fff"/>
    </marker>
    <marker id="arrow-small" viewBox="0 0 10 6" refX="10" refY="3" markerWidth="20" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
      <path d="M0 0 L10 3 L0 6 Z" fill="#fff"/>
    </marker>
  </defs>

  <g id="paper">
    <rect width="${g.width}" height="${g.height}" fill="#1b3f73"/>
  </g>

  <g id="sheet" fill="none" stroke="#fff">
    <rect x="${g.gridX}" y="${g.gridY}" width="${g.frameX + g.frameW - g.gridX}" height="${g.frameH}" fill="url(#grid)" stroke="none"/>
    <rect x="${g.frameX}" y="${g.frameY}" width="${g.frameW}" height="${g.frameH}" stroke-width="10"/>
  </g>

${ruler(g)}
`
}

export function viewIcon(x, y, face) {
  const at = (u, v) => `${round(x + (u * GRID) / 2)} ${round(y + (v * GRID) / 2)}`
  const faces = {
    top: [
      [0, -1],
      [1, -0.5],
      [0, 0],
      [-1, -0.5],
    ],
    front: [
      [-1, -0.5],
      [0, 0],
      [0, 1],
      [-1, 0.5],
    ],
    side: [
      [0, 0],
      [1, -0.5],
      [1, 0.5],
      [0, 1],
    ],
  }
  const polygon = (points) => `M${points.map((p) => at(...p)).join(" L")} Z`
  const outline = polygon([
    [0, -1],
    [1, -0.5],
    [1, 0.5],
    [0, 1],
    [-1, 0.5],
    [-1, -0.5],
  ])
  return `    <g>
      <path d="${polygon(faces[face])}" fill="#fff"/>
      <path d="${outline} M${at(0, 0)} L${at(0, 1)} M${at(0, 0)} L${at(1, -0.5)} M${at(0, 0)} L${at(-1, -0.5)}"/>
    </g>`
}

export function titleBlockSvg(g, titleBlock) {
  const values = { ...titleBlock, format: g.paperName, x: g.titleBlockX, y: g.titleBlockY }
  return fs
    .readFileSync(path.join(TOOLS_DIR, g.titleBlockFile), "utf8")
    .replace(/{{(\w+)}}/g, (_, k) => values[k])
}
