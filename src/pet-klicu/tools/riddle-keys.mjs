import fs from "node:fs"
import { fileURLToPath } from "node:url"
import {
  CAP_HEIGHT,
  GROOVE,
  HOLES,
  HOLE_ABOVE_CENTER,
  TEXT_BELOW_CENTER,
  TEXT_FONT,
  TEXT_FONT_FAMILY,
  head,
  keyPieces,
} from "./keys.mjs"

const OUTLINE = 3
const VIEW_BOX = { x: -46, y: -25, width: 366, height: 170 }
const WIDTH = 320

const COLORS = {
  red: { fill: "#D9443A", line: "#8E2A23", ink: "#FFF1EF" },
  grey: { fill: "#A3A8AE", line: "#63686E", ink: "#1F2226" },
  yellow: { fill: "#E8C531", line: "#8C7413", ink: "#3B3005" },
  green: { fill: "#3E9B4F", line: "#24612F", ink: "#F0FFF2" },
  blue: { fill: "#2F66D0", line: "#173E8C", ink: "#EAF0FF" },
}

const round = (x) => Math.round(x * 10) / 10

export function riddleKeySvg(part, idSuffix = "") {
  const { fill, line, ink } = COLORS[part.color]
  const { blade, collar, bow } = keyPieces(part)
  const h = head(part.bow)
  const id = `${part.id}${idSuffix}`
  const shapes = (stroke) =>
    `${blade}${collar}<g transform="${h.transform}"${stroke ? ` stroke-width="${round((stroke / h.strokeScale) * 100) / 100}"` : ""}>${bow}</g>`
  const hole = HOLES[part.hole]([round(h.centerU), round(h.centerV - HOLE_ABOVE_CENTER)])
  const { x, y, width, height } = VIEW_BOX
  const area = `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#fff"/>`
  return (
    `<svg width="${WIDTH}" height="${Math.round((WIDTH * height) / width)}" viewBox="${x} ${y} ${width} ${height}" xmlns="http://www.w3.org/2000/svg">` +
    `<defs><mask id="${id}-hole">${area}<g fill="#000">${hole}</g></mask>` +
    `<mask id="${id}-outside">${area}<g fill="#000">${shapes()}</g></mask></defs>` +
    `<g mask="url(#${id}-hole)">` +
    `<g fill="${fill}">${shapes()}</g>` +
    `<g mask="url(#${id}-outside)" fill="none" stroke="${line}" stroke-width="${2 * OUTLINE}" stroke-linejoin="round">${shapes(2 * OUTLINE)}</g>` +
    `<g fill="none" stroke="${line}" stroke-width="2" stroke-linejoin="round">${hole}</g>` +
    `<path d="M${GROOVE.from},${GROOVE.at} H${GROOVE.to}" stroke="${line}" stroke-width="1.5" opacity=".6"/>` +
    `<text x="${round(h.centerU)}" y="${round(h.centerV + TEXT_BELOW_CENTER + (TEXT_FONT * CAP_HEIGHT) / 2)}" text-anchor="middle" font-family="${TEXT_FONT_FAMILY}" font-size="${TEXT_FONT}" fill="${ink}">${part.text}</text>` +
    `</g></svg>`
  )
}

function updateRiddle(drawingPath, riddlePath) {
  const drawing = JSON.parse(fs.readFileSync(drawingPath, "utf8"))
  let riddle = fs.readFileSync(riddlePath, "utf8")
  for (const part of drawing.parts) {
    const letter = part.id.at(-1).toUpperCase()
    const block = new RegExp(`(\\*\\*${letter}\\*\\*\\n\\n)<svg[\\s\\S]*?</svg>`)
    if (!block.test(riddle)) throw new Error(`No drawing for key ${letter} in ${riddlePath}`)
    riddle = riddle.replace(block, (_, heading) => heading + riddleKeySvg(part))
  }
  fs.writeFileSync(riddlePath, riddle)
  console.log(`${riddlePath}: ${drawing.parts.map((p) => p.id).join(", ")}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  updateRiddle(process.argv[2], process.argv[3])
