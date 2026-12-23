const CREASE_COS = Math.cos((30 * Math.PI) / 180)
const RASTER_PER_MM = 50
const DEPTH_TOLERANCE_MM = 0.03

const VIEWS = {
  front: { dir: [0, -1, 0], project: (q) => [q[0], -q[2], -q[1]] },
  side: { dir: [1, 0, 0], project: (q) => [q[1], -q[2], q[0]] },
  top: { dir: [0, 0, 1], project: (q) => [q[0], -q[1], q[2]] },
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

function readMesh(buffer) {
  const count = buffer.readUInt32LE(80)
  const vertices = []
  const ids = new Map()
  const faces = []
  for (let i = 0; i < count; i++) {
    const offset = 84 + i * 50 + 12
    const face = []
    for (let v = 0; v < 3; v++) {
      const p = [0, 1, 2].map((a) => buffer.readFloatLE(offset + v * 12 + a * 4))
      const key = p.map((x) => Math.round(x * 1e4)).join(",")
      if (!ids.has(key)) {
        ids.set(key, vertices.length)
        vertices.push(p)
      }
      face.push(ids.get(key))
    }
    if (new Set(face).size === 3) faces.push(face)
  }
  return { vertices, faces }
}

function faceNormals({ vertices, faces }) {
  return faces.map((f) => {
    const n = cross(sub(vertices[f[1]], vertices[f[0]]), sub(vertices[f[2]], vertices[f[0]]))
    const length = Math.hypot(...n) || 1
    return n.map((x) => x / length)
  })
}

function edgeFaces(faces) {
  const edges = new Map()
  faces.forEach((f, i) => {
    for (let k = 0; k < 3; k++) {
      const a = f[k]
      const b = f[(k + 1) % 3]
      const key = a < b ? `${a}_${b}` : `${b}_${a}`
      if (!edges.has(key)) edges.set(key, [])
      edges.get(key).push(i)
    }
  })
  return edges
}

function bounds2d(points) {
  const min = [Infinity, Infinity]
  const max = [-Infinity, -Infinity]
  for (const p of points) {
    for (let a = 0; a < 2; a++) {
      min[a] = Math.min(min[a], p[a])
      max[a] = Math.max(max[a], p[a])
    }
  }
  return { min, max }
}

function depthBuffer(points, faces, min, max) {
  const width = Math.ceil((max[0] - min[0]) * RASTER_PER_MM) + 4
  const height = Math.ceil((max[1] - min[1]) * RASTER_PER_MM) + 4
  const depth = new Float32Array(width * height).fill(-Infinity)
  const toPixel = (q) => [
    (q[0] - min[0]) * RASTER_PER_MM + 2,
    (q[1] - min[1]) * RASTER_PER_MM + 2,
    q[2],
  ]
  for (const f of faces) {
    const q = f.map((i) => toPixel(points[i]))
    const area =
      (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1])
    if (Math.abs(area) < 1e-9) continue
    const x0 = Math.max(0, Math.floor(Math.min(q[0][0], q[1][0], q[2][0])))
    const x1 = Math.min(width - 1, Math.ceil(Math.max(q[0][0], q[1][0], q[2][0])))
    const y0 = Math.max(0, Math.floor(Math.min(q[0][1], q[1][1], q[2][1])))
    const y1 = Math.min(height - 1, Math.ceil(Math.max(q[0][1], q[1][1], q[2][1])))
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5
        const py = y + 0.5
        const w0 = ((q[1][0] - px) * (q[2][1] - py) - (q[2][0] - px) * (q[1][1] - py)) / area
        const w1 = ((q[2][0] - px) * (q[0][1] - py) - (q[0][0] - px) * (q[2][1] - py)) / area
        const w2 = 1 - w0 - w1
        if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue
        const z = w0 * q[0][2] + w1 * q[1][2] + w2 * q[2][2]
        const k = y * width + x
        if (z > depth[k]) depth[k] = z
      }
    }
  }
  const nearestAround = (x, y) => {
    let m = Infinity
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const X = x + i
        const Y = y + j
        if (X < 0 || Y < 0 || X >= width || Y >= height) return -Infinity
        m = Math.min(m, depth[Y * width + X])
      }
    }
    return m
  }
  return { toPixel, nearestAround }
}

function isDrawnEdge(adjacent, normals, dir) {
  if (adjacent.length !== 2) return true
  const [n1, n2] = adjacent.map((i) => normals[i])
  if (dot(n1, n2) < CREASE_COS) return true
  const s1 = dot(n1, dir)
  const s2 = dot(n2, dir)
  return s1 > 1e-6 !== s2 > 1e-6 && Math.abs(s1) + Math.abs(s2) > 1e-4
}

function visibleSegments(a, b, buffer) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (length < 1e-4) return []
  const steps = Math.max(1, Math.ceil(length * RASTER_PER_MM))
  const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  const visible = []
  for (let s = 0; s <= steps; s++) {
    const q = at(s / steps)
    const p = buffer.toPixel(q)
    visible.push(
      q[2] >= buffer.nearestAround(Math.floor(p[0]), Math.floor(p[1])) - DEPTH_TOLERANCE_MM,
    )
  }
  const segments = []
  let start = 0
  for (let s = 1; s <= steps + 1; s++) {
    if (s <= steps && visible[s] === visible[start]) continue
    if (visible[start]) {
      const t0 = start === 0 ? 0 : (start - 0.5) / steps
      const t1 = s === steps + 1 ? 1 : (s - 0.5) / steps
      if (t1 > t0) segments.push([at(t0).slice(0, 2), at(t1).slice(0, 2)])
    }
    start = s
  }
  return segments
}

export function extractViews(stlBuffer) {
  const mesh = readMesh(stlBuffer)
  const normals = faceNormals(mesh)
  const edges = edgeFaces(mesh.faces)
  const result = {}
  for (const [name, { dir, project }] of Object.entries(VIEWS)) {
    const points = mesh.vertices.map(project)
    const { min, max } = bounds2d(points)
    const buffer = depthBuffer(points, mesh.faces, min, max)
    const segments = []
    for (const [key, adjacent] of edges) {
      if (!isDrawnEdge(adjacent, normals, dir)) continue
      const [a, b] = key.split("_").map(Number)
      segments.push(...visibleSegments(points[a], points[b], buffer))
    }
    result[name] = { min, max, segments }
  }
  return { mesh, views: result }
}
