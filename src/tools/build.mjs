import fs from "node:fs"
import path from "node:path"
import { extractViews } from "./stl-edges.mjs"
import {
  FONT,
  GRID,
  UNITS_PER_MM,
  sheetGeometry,
  sheetSvg,
  titleBlockSvg,
  viewIcon,
} from "./sheet.mjs"
import { PART_KINDS } from "./parts.mjs"

const GAP = GRID
const SIMPLIFY_TOLERANCE_MM = 0.004

const round = (x) => Math.round(x * 10) / 10
const VIEW_ORDER = ["front", "side", "top"]
const PART_GAP = 2 * GRID
const DIMENSION_BELOW = 2 * GRID

function chainSegments(segments) {
  const key = (p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`
  const byEnd = new Map()
  segments.forEach((s, i) => {
    for (const end of s) {
      const k = key(end)
      if (!byEnd.has(k)) byEnd.set(k, [])
      byEnd.get(k).push(i)
    }
  })
  const used = new Uint8Array(segments.length)
  const lines = []
  for (let i = 0; i < segments.length; i++) {
    if (used[i]) continue
    used[i] = 1
    const line = [...segments[i]]
    for (const forward of [true, false]) {
      for (;;) {
        const end = forward ? line[line.length - 1] : line[0]
        const next = (byEnd.get(key(end)) || []).find((j) => !used[j])
        if (next === undefined) break
        used[next] = 1
        const [p, q] = segments[next]
        const far = key(p) === key(end) ? q : p
        if (forward) line.push(far)
        else line.unshift(far)
      }
    }
    lines.push(line)
  }
  return lines
}

function simplify(points, tolerance) {
  if (points.length < 3) return points
  const a = points[0]
  const c = points[points.length - 1]
  const lengthSq = (c[0] - a[0]) ** 2 + (c[1] - a[1]) ** 2
  let maxDistance = 0
  let index = 0
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]
    const t =
      lengthSq < 1e-18
        ? 0
        : Math.max(
            0,
            Math.min(1, ((p[0] - a[0]) * (c[0] - a[0]) + (p[1] - a[1]) * (c[1] - a[1])) / lengthSq),
          )
    const d = Math.hypot(p[0] - a[0] - t * (c[0] - a[0]), p[1] - a[1] - t * (c[1] - a[1]))
    if (d > maxDistance) {
      maxDistance = d
      index = i
    }
  }
  if (maxDistance <= tolerance) return [a, c]
  return simplify(points.slice(0, index + 1), tolerance)
    .slice(0, -1)
    .concat(simplify(points.slice(index), tolerance))
}

function gridSnapping(sheet) {
  const snap = (origin, step) => (v) => step((v - origin) / GRID) * GRID + origin
  return {
    snapX: snap(sheet.gridX, Math.round),
    snapY: snap(sheet.gridY, Math.round),
    ceilY: snap(sheet.gridY, Math.ceil),
  }
}

function viewSize(view) {
  return {
    w: (view.max[0] - view.min[0]) * UNITS_PER_MM,
    h: (view.max[1] - view.min[1]) * UNITS_PER_MM,
  }
}

function placeRows(part, sheet, snapping, iconTop) {
  const { snapX, snapY, ceilY } = snapping
  const left = sheet.gridX + sheet.outerGap
  const maxX = sheet.frameX + sheet.frameW - sheet.outerGap
  const items = VIEW_ORDER.map((name) => ({
    name,
    ...viewSize(part.views[name]),
    ...part.kind.reach(name, part.sizes),
  }))
  const rows = [[]]
  let cursor = left
  for (const item of items) {
    let cx = snapX(cursor + item.left + item.w / 2)
    if (cx + item.w / 2 + item.right > maxX && rows.at(-1).length) {
      rows.push([])
      cx = snapX(left + item.left + item.w / 2)
    }
    rows.at(-1).push({ ...item, cx })
    cursor = cx + item.w / 2 + Math.max(item.right, 0) + GAP
  }
  const geo = {}
  const icons = []
  let top = iconTop
  let bottom = iconTop
  for (const row of rows) {
    const viewsTop = top + GRID + GAP
    const snapped = row.find((item) => part.kind.centerSnapped.includes(item.name))
    const yTop = snapped ? snapY(viewsTop + snapped.h / 2 + GRID / 2 - 1) - snapped.h / 2 : viewsTop
    for (const item of row) {
      geo[item.name] = {
        x: item.cx - item.w / 2,
        y: yTop,
        w: item.w,
        h: item.h,
        cx: item.cx,
        cy: yTop + item.h / 2,
      }
      icons.push({ name: item.name, x: item.cx, y: top + GRID / 2 })
    }
    bottom = Math.max(...row.map((item) => yTop + item.h + DIMENSION_BELOW))
    top = ceilY(bottom + GAP)
  }
  return { geo, icons, bottom }
}

function layout(parts, sheet) {
  const snapping = gridSnapping(sheet)
  let labelTop = sheet.gridY + sheet.outerGap
  return parts.map((part) => {
    const labelBaseline = labelTop + 45
    const iconTop = snapping.snapY(labelBaseline + GAP)
    const placed = placeRows(part, sheet, snapping, iconTop)
    labelTop = snapping.ceilY(placed.bottom + PART_GAP)
    return { ...placed, left: sheet.gridX + sheet.outerGap, labelBaseline, snapping }
  })
}

function viewPaths(id, views, geo) {
  return VIEW_ORDER.map((name) => {
    const v = views[name]
    const g = geo[name]
    const toSheet = (p) => [
      round((p[0] - v.min[0]) * UNITS_PER_MM + g.x),
      round((p[1] - v.min[1]) * UNITS_PER_MM + g.y),
    ]
    const d = chainSegments(v.segments)
      .map(
        (line) =>
          `M${simplify(line, SIMPLIFY_TOLERANCE_MM)
            .map(toSheet)
            .map((p) => p.join(" "))
            .join(" ")}`,
      )
      .join(" ")
      .replace(/ (?=-)/g, "")
    return `  <g id="${id}-${name}-view" fill="none" stroke="#fff" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">
    <path d="${d}"/>
  </g>
`
  }).join("\n")
}

function annotations(id, part, place) {
  const marks = part.kind.annotate(place.geo, part.sizes, place.snapping)
  return `  <g id="${id}-dimensions" fill="none" stroke="#fff" stroke-width="2.5">
    ${marks.map((m) => m.path).join("\n    ")}
  </g>

  <g id="${id}-labels" fill="#fff" font-family="${FONT}" text-anchor="middle">
    <text x="${place.left}" y="${place.labelBaseline}" font-size="48" font-weight="bold" letter-spacing="5" text-anchor="start">${part.label}</text>
    <g font-size="35">
      ${marks.map((m) => m.text).join("\n      ")}
    </g>
  </g>

  <g id="${id}-view-icons" fill="none" stroke="#fff" stroke-width="3.5" stroke-linejoin="round">
${place.icons.map((icon) => viewIcon(round(icon.x), icon.y, icon.name)).join("\n")}
  </g>
`
}

function loadPart(spec, stlPath) {
  const kind = PART_KINDS[spec.kind]
  if (!kind) throw new Error(`Unknown part kind "${spec.kind}"`)
  const { mesh, views } = extractViews(fs.readFileSync(stlPath))
  return { ...spec, kind, views, sizes: kind.measure(mesh) }
}

function build(drawingPath, stlPaths) {
  const drawing = JSON.parse(fs.readFileSync(drawingPath, "utf8"))
  if (stlPaths.length !== drawing.parts.length) {
    throw new Error(
      `Expected ${drawing.parts.length} STL paths (one per part), got ${stlPaths.length}`,
    )
  }
  const parts = drawing.parts.map((spec, i) => loadPart(spec, stlPaths[i]))
  const sheet = sheetGeometry(drawing.paper)
  const places = layout(parts, sheet)
  const body = parts
    .map(
      (part, i) =>
        `${viewPaths(part.id, part.views, places[i].geo)}\n${annotations(part.id, part, places[i])}`,
    )
    .join("\n")
  const out = path.join(path.dirname(drawingPath), drawing.output)
  fs.writeFileSync(
    out,
    `${sheetSvg(sheet)}${body}\n${titleBlockSvg(sheet, drawing.titleBlock)}</svg>\n`,
  )
  console.log(`${out}: ${parts.map((p) => p.id).join(", ")}`)
}

build(process.argv[2], process.argv.slice(3))
