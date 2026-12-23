import { GRID, UNITS_PER_MM } from "./sheet.mjs"

const GAP = GRID
const DIAGONAL = Math.SQRT1_2
const ARROW = 'marker-end="url(#arrow)"'
const TEXT_OFFSET = 35
const CHAR_WIDTH = 21
const SMALL_FONT = 25
const HOLE_LINK_MM = 1
const HOLE_MIN_POINTS = 6
const INSIDE_ARROWS_MIN = 45
const GROOVE_SAMPLE_MM = 0.02
const GAP_MM = GAP / UNITS_PER_MM
const GROOVE_LEADER_CLEARANCE_MM = 0.4

const round = (x) => Math.round(x * 10) / 10
const formatMm = (x) => (+x.toFixed(1)).toString()

function bounds(vertices) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const p of vertices) {
    p.forEach((x, a) => {
      min[a] = Math.min(min[a], x)
      max[a] = Math.max(max[a], x)
    })
  }
  return { min, max }
}

function clusterHoles(points) {
  const parent = points.map((_, i) => i)
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const cells = new Map()
  const cellKey = (x, y) => `${Math.floor(x / HOLE_LINK_MM)},${Math.floor(y / HOLE_LINK_MM)}`
  points.forEach((p, i) => {
    const k = cellKey(p[0], p[1])
    if (!cells.has(k)) cells.set(k, [])
    cells.get(k).push(i)
  })
  points.forEach((p, i) => {
    const cx = Math.floor(p[0] / HOLE_LINK_MM)
    const cy = Math.floor(p[1] / HOLE_LINK_MM)
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const j of cells.get(`${cx + dx},${cy + dy}`) || []) {
          if (Math.hypot(p[0] - points[j][0], p[1] - points[j][1]) < HOLE_LINK_MM) {
            parent[find(i)] = find(j)
          }
        }
      }
    }
  })
  const groups = new Map()
  points.forEach((p, i) => {
    const root = find(i)
    if (!groups.has(root)) groups.set(root, [])
    groups.get(root).push(p)
  })
  return [...groups.values()]
    .filter((group) => group.length >= HOLE_MIN_POINTS)
    .map((group) => {
      const x = group.reduce((s, p) => s + p[0], 0) / group.length
      const y = group.reduce((s, p) => s + p[1], 0) / group.length
      const r = group.reduce((s, p) => s + Math.hypot(p[0] - x, p[1] - y), 0) / group.length
      return { x, y, r }
    })
}

function fontAttr(fontSize) {
  return fontSize ? ` font-size="${fontSize}"` : ""
}

function bothArrows(marker) {
  return `marker-start="url(#${marker})" marker-end="url(#${marker})"`
}

function horizontalDimension(
  x1,
  x2,
  y,
  text,
  { marker = "arrow", textAbove = false, fontSize = null } = {},
) {
  if (x2 < x1) [x1, x2] = [x2, x1]
  const textY = textAbove ? y - 10 : y + TEXT_OFFSET
  return {
    path: `<path d="M${round(x1)} ${y} H${round(x2)}" ${bothArrows(marker)}/>`,
    text: `<text x="${round((x1 + x2) / 2)}" y="${textY}"${fontAttr(fontSize)}>${text}</text>`,
  }
}

function verticalDimension(x, y1, y2, text, { marker = "arrow", fontSize = null } = {}) {
  const mid = round((y1 + y2) / 2)
  const label = `<text x="${x - 15}" y="${mid}"${fontAttr(fontSize)} transform="rotate(-90 ${x - 15} ${mid})">${text}</text>`
  if (marker !== "arrow" || y2 - y1 > INSIDE_ARROWS_MIN) {
    return {
      path: `<path d="M${x} ${round(y1)} V${round(y2)}" ${bothArrows(marker)}/>`,
      text: label,
    }
  }
  return {
    path: `<path d="M${x} ${round(y1 - 2 * GRID)} V${round(y1)}" ${ARROW}/>\n    <path d="M${x} ${round(y2 + 2 * GRID)} V${round(y2)}" ${ARROW}/>`,
    text: label,
  }
}

function holeLeader(cx, cy, r, reach, text) {
  const at = (d) => [round(cx + d * DIAGONAL), round(cy - d * DIAGONAL)]
  const [endX, endY] = [round(cx + reach), round(cy - reach)]
  const shoulder = text.length * CHAR_WIDTH + 20
  return {
    path: `<path d="M${at(-r - 60).join(" ")} L${at(-r).join(" ")}" ${ARROW}/>\n    <path d="M${round(endX + shoulder)} ${endY} H${endX} L${at(r).join(" ")}" ${ARROW}/>`,
    text: `<text x="${round(endX + 10)}" y="${round(endY - 15)}" text-anchor="start">${text}</text>`,
    right: endX + shoulder,
  }
}

const cylinder = {
  measure(mesh) {
    const { min, max } = bounds(mesh.vertices)
    const cx = (min[0] + max[0]) / 2
    const cy = (min[1] + max[1]) / 2
    const holeRadius = Math.min(
      ...mesh.vertices
        .filter((p) => p[2] > max[2] - 0.01)
        .map((p) => Math.hypot(p[0] - cx, p[1] - cy)),
    )
    return { diameter: max[0] - min[0], height: max[2] - min[2], holeRadius }
  },
  centerSnapped: ["top"],
  reach(name, sizes) {
    const w = sizes.diameter * UNITS_PER_MM
    if (name === "front") return { left: 2 * GRID, right: 0 }
    if (name === "top") {
      const text = `Ø${formatMm(2 * sizes.holeRadius)}`
      return { left: 0, right: (w / 2 + GAP) * DIAGONAL - w / 2 + text.length * CHAR_WIDTH + 20 }
    }
    return { left: 0, right: 0 }
  },
  annotate(geo, sizes, { snapX, snapY }) {
    const { front: f, top: t } = geo
    const diameter = `Ø${formatMm(sizes.diameter)}`
    return [
      horizontalDimension(f.x, f.x + f.w, snapY(f.y + f.h + GAP), diameter),
      verticalDimension(snapX(f.x - GAP), f.y, f.y + f.h, formatMm(sizes.height)),
      horizontalDimension(t.x, t.x + t.w, snapY(t.y + t.h + GAP), diameter),
      holeLeader(
        t.cx,
        t.cy,
        sizes.holeRadius * UNITS_PER_MM,
        (t.w / 2 + GAP) * DIAGONAL,
        `Ø${formatMm(2 * sizes.holeRadius)}`,
      ),
    ]
  },
}

function surfaceAlongX(mesh, x) {
  const faces = mesh.faces
    .map((f) => f.map((i) => mesh.vertices[i]))
    .filter(([a, b, c]) => {
      const nz = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
      return nz > 1e-9 && Math.min(a[0], b[0], c[0]) <= x && Math.max(a[0], b[0], c[0]) >= x
    })
  return (y) => {
    let top = -Infinity
    for (const [a, b, c] of faces) {
      const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
      const w1 = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d
      const w2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d
      const w0 = 1 - w1 - w2
      if (w0 < -1e-9 || w1 < -1e-9 || w2 < -1e-9) continue
      top = Math.max(top, w0 * a[2] + w1 * b[2] + w2 * c[2])
    }
    return top
  }
}

function grooveRuns(mesh, x, min, max) {
  const height = surfaceAlongX(mesh, x)
  const inGroove = (y) => {
    const z = height(y)
    return z > min[2] + 0.2 && z < max[2] - 0.2
  }
  const edge = (outside, inside) => {
    for (let k = 0; k < 30; k++) {
      const mid = (outside + inside) / 2
      if (inGroove(mid)) inside = mid
      else outside = mid
    }
    return (outside + inside) / 2
  }
  const runs = []
  let start = null
  for (let y = min[1]; y <= max[1]; y += GROOVE_SAMPLE_MM) {
    const inside = inGroove(y)
    if (inside && start === null) start = edge(y - GROOVE_SAMPLE_MM, y)
    if (!inside && start !== null) {
      runs.push([start, edge(y, y - GROOVE_SAMPLE_MM)])
      start = null
    }
  }
  return runs
}

function segmentClearance(holes, from, to) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  const lengthSq = dx * dx + dy * dy
  return Math.min(
    ...holes.map((h) => {
      const t = Math.max(0, Math.min(1, ((h.x - from[0]) * dx + (h.y - from[1]) * dy) / lengthSq))
      return Math.hypot(h.x - from[0] - t * dx, h.y - from[1] - t * dy) - h.r
    }),
  )
}

function grooveLeaderTip(sizes) {
  const { holes, min, max, grooveTopEdge } = sizes
  const columns = holes.map((h) => h.x)
  const rise = max[1] + GAP_MM - grooveTopEdge
  for (let x = Math.min(...columns); x <= Math.max(...columns); x += 0.1) {
    const end = [x - rise, max[1] + GAP_MM]
    if (end[0] < min[0]) continue
    const clearance = segmentClearance(holes, [x, grooveTopEdge], end)
    if (clearance >= GROOVE_LEADER_CLEARANCE_MM) return x
  }
  throw new Error("No clear path for the groove leader")
}

function plateMeasure(mesh) {
  const { min, max } = bounds(mesh.vertices)
  const inside = (p) =>
    p[2] > max[2] - 0.01 &&
    p[0] > min[0] + 0.01 &&
    p[0] < max[0] - 0.01 &&
    p[1] > min[1] + 0.01 &&
    p[1] < max[1] - 0.01
  const holes = clusterHoles(mesh.vertices.filter(inside))
  const diameters = holes.map((h) => 2 * h.r).sort((a, b) => a - b)
  const cornerHole = holes.reduce((best, h) => (h.x - h.y > best.x - best.y ? h : best))
  const bottomRow = holes
    .filter((h) => Math.abs(h.y - cornerHole.y) < 0.5)
    .sort((a, b) => b.x - a.x)
  const runs = grooveRuns(mesh, (bottomRow[0].x + bottomRow[1].x) / 2, min, max)
  const widths = runs.map(([a, b]) => b - a).sort((a, b) => a - b)
  const sizes = {
    min,
    max,
    width: max[0] - min[0],
    length: max[1] - min[1],
    thickness: max[2] - min[2],
    holes,
    holeDiameter: diameters[Math.floor(diameters.length / 2)],
    cornerHole,
    grooveWidth: widths[Math.floor(widths.length / 2)],
    grooveTopEdge: Math.max(...runs.map(([, b]) => b)),
  }
  return { ...sizes, grooveTipX: grooveLeaderTip(sizes) }
}

function plateMarks(t, sizes) {
  const toSheet = (x, y) => [
    t.x + (x - sizes.min[0]) * UNITS_PER_MM,
    t.y + (sizes.max[1] - y) * UNITS_PER_MM,
  ]
  const topRight = sizes.holes.reduce((best, h) => (h.x + h.y > best.x + best.y ? h : best))
  const [hx, hy] = toSheet(topRight.x, topRight.y)
  const holeReach = Math.min(t.x + t.w - hx, hy - t.y) + GAP
  const [tipX, tipY] = toSheet(sizes.grooveTipX, sizes.grooveTopEdge)
  const grooveReach = tipY - t.y + GAP
  const grooveText = formatMm(sizes.grooveWidth)
  const grooveShoulder = grooveText.length * CHAR_WIDTH + 40
  const [cx, cy] = toSheet(sizes.cornerHole.x, sizes.cornerHole.y)
  return {
    hole: { x: hx, y: hy, reach: holeReach, text: `Ø${formatMm(sizes.holeDiameter)}` },
    groove: {
      tipX,
      tipY,
      endX: tipX - grooveReach,
      endY: tipY - grooveReach,
      text: grooveText,
      shoulder: grooveShoulder,
    },
    corner: { x: cx, y: cy, right: t.x + t.w, bottom: t.y + t.h },
  }
}

function grooveLeader({ tipX, tipY, endX, endY, text, shoulder }) {
  return {
    path: `<path d="M${round(endX - shoulder)} ${round(endY)} H${round(endX)} L${round(tipX)} ${round(tipY)}" ${ARROW}/>`,
    text: `<text x="${round(endX - 10)}" y="${round(endY - 15)}" text-anchor="end">${text}</text>`,
  }
}

const plate = {
  measure: plateMeasure,
  centerSnapped: [],
  reach(name, sizes) {
    if (name === "front") return { left: 2 * GRID, right: 0 }
    if (name === "top") {
      const w = sizes.width * UNITS_PER_MM
      const marks = plateMarks({ x: 0, y: 0, w, h: sizes.length * UNITS_PER_MM }, sizes)
      const right = marks.hole.x + marks.hole.reach + marks.hole.text.length * CHAR_WIDTH + 20 - w
      const left = -(marks.groove.endX - marks.groove.shoulder)
      return { left: Math.max(2 * GRID, left), right: Math.max(0, right) }
    }
    return { left: 0, right: 0 }
  },
  annotate(geo, sizes, { snapX, snapY }) {
    const { front: f, side: s, top: t } = geo
    const marks = plateMarks(t, sizes)
    const { corner } = marks
    return [
      horizontalDimension(f.x, f.x + f.w, snapY(f.y + f.h + GAP), formatMm(sizes.width)),
      verticalDimension(snapX(f.x - GAP), f.y, f.y + f.h, formatMm(sizes.thickness)),
      horizontalDimension(s.x, s.x + s.w, snapY(s.y + s.h + GAP), formatMm(sizes.length)),
      horizontalDimension(t.x, t.x + t.w, snapY(t.y + t.h + GAP), formatMm(sizes.width)),
      verticalDimension(snapX(t.x - GAP), t.y, t.y + t.h, formatMm(sizes.length)),
      holeLeader(
        marks.hole.x,
        marks.hole.y,
        (sizes.holeDiameter / 2) * UNITS_PER_MM,
        marks.hole.reach,
        marks.hole.text,
      ),
      grooveLeader(marks.groove),
      horizontalDimension(
        corner.x,
        corner.right,
        round(corner.y),
        formatMm(sizes.max[0] - sizes.cornerHole.x),
        { marker: "arrow-small", textAbove: true, fontSize: SMALL_FONT },
      ),
      verticalDimension(
        round(corner.x),
        corner.y,
        corner.bottom,
        formatMm(sizes.cornerHole.y - sizes.min[1]),
        { marker: "arrow-small", fontSize: SMALL_FONT },
      ),
    ]
  },
}

export const PART_KINDS = { cylinder, plate }
