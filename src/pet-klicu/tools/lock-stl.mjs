import fs from "node:fs"
import path from "node:path"
import Module from "manifold-3d"
import opentype from "opentype.js"
import { BLADE_AXIS, BLADE_END, BLADE_ROOT_X, BLADE_TIP, COLLAR_FACE, keyPieces } from "./keys.mjs"
import {
  KEY_THICKNESS,
  MM_PER_KEY_UNIT,
  keySolid,
  stlBinary,
  svgContours,
} from "./stl-geometry.mjs"

const CLEAR = 0.3
const KEY_CLEAR = 0.4
const SAMPLE = 0.25
const HALF_THICKNESS = KEY_THICKNESS / 2

const CASE = { x0: -23, x1: 23, z0: -11, z1: 17 }
const SCREWS = [
  [-19.5, -7],
  [19.5, -7],
  [-19.5, 13.3],
  [19.5, 13.3],
]
const SCREW_CLEAR_R = 1.7
const SCREW_TAP_R = 1.3
const SCREW_HEAD_R = 2.9
const SCREW_HEAD_DEPTH = 3
const SCREW_LENGTH = 30

const ESCUTCHEON = { thickness: 2, r: 12, holeR: 1.1, holeX: 9 }
const COVER_THICKNESS = 5
const TIP_IN_COVER = 1.4

const BOLT = { bottom: 5, height: 6, channelX0: -16.6 }
const STAPLE = { tab: [13.5, 16.5], lip: [10.5, 13.5], bottom: 2.7, lipTop: 4.7, plate: [7, 24] }
const LIP_OVERLAP = 2
const DETENT = { x: -8, bumpR: 0.6, dentR: 0.7, beam: [-17, -6], beamHeight: 1.2, gap: 1 }

const FACEPLATE = { x: 26, y0: 4, thickness: 2.5, screwX: 24, screwR: 1.8, sinkR: 3.6 }
const PEG = { halfWidth: 2, height: 2 }
const STAPLE_PLATE = 2
const STAPLE_SCREW_R = 1.5

const MIN_TRAVEL = 3
const WRONG_KEY_LIMIT = 30
const TURN_STEP = 5

const mm = (u) => (u - COLLAR_FACE) * MM_PER_KEY_UNIT
const rect = (x0, z0, x1, z1) => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
]

function bladeSpan(part) {
  const [contour] = svgContours(keyPieces(part).blade)
  return (u) => {
    const vs = []
    contour.forEach((p, i) => {
      const q = contour[(i + 1) % contour.length]
      if ((p[0] - u) * (q[0] - u) <= 0 && p[0] !== q[0])
        vs.push(p[1] + ((q[1] - p[1]) * (u - p[0])) / (q[0] - p[0]))
      else if (p[0] === u) vs.push(p[1])
    })
    return vs.length ? [Math.min(...vs), Math.max(...vs)] : null
  }
}

function radiusAt(span, u) {
  const s = span(u)
  if (!s) return 0
  const r = Math.max(Math.abs(s[0] - BLADE_AXIS), Math.abs(s[1] - BLADE_AXIS)) * MM_PER_KEY_UNIT
  return Math.hypot(r, HALF_THICKNESS)
}

function intervals(us, test) {
  const found = []
  let start = null
  us.forEach((u, i) => {
    if (test(u) && start === null) start = u
    if ((!test(u) || i === us.length - 1) && start !== null) {
      found.push([start, test(u) ? u : us[i - 1]])
      start = null
    }
  })
  return found
}

function analyseKeys(parts, answerId) {
  const answer = parts.find((p) => p.id === answerId)
  if (!answer) throw new Error(`No key ${answerId} in the drawing`)
  const us = []
  for (let u = COLLAR_FACE; u <= BLADE_END; u += SAMPLE) us.push(u)
  const span = bladeSpan(answer)
  const cutUs = us.filter((u) => u >= BLADE_ROOT_X && u <= BLADE_TIP[0])
  const radius = (u) => radiusAt(span, u)
  const floor = Math.min(...cutUs.map(radius))
  const peak = Math.max(...cutUs.map(radius))
  const notches = intervals(cutUs, (u) => radius(u) <= floor + 0.05)
  const teeth = intervals(cutUs, (u) => radius(u) >= peak - 0.05)
  const sweep = Math.max(...parts.flatMap((p) => us.map((u) => radiusAt(bladeSpan(p), u))))
  const deepest = Math.max(...parts.flatMap((p) => us.map((u) => bladeSpan(p)(u)?.[1] ?? 0)))
  const top = Math.min(...us.map((u) => span(u)?.[0] ?? BLADE_AXIS))
  const rootR = Math.max(...us.filter((u) => mm(u) <= ESCUTCHEON.thickness + KEY_CLEAR).map(radius))
  const coverY0 = mm(BLADE_END) - TIP_IN_COVER
  const pivotR = Math.max(...us.filter((u) => mm(u) >= coverY0).map(radius)) + KEY_CLEAR
  return {
    answer,
    wards: notches.map(([u0, u1]) => ({
      y0: mm(u0) + KEY_CLEAR,
      y1: mm(u1) - KEY_CLEAR,
      r: floor + KEY_CLEAR,
    })),
    tooth: teeth.at(-1).map(mm),
    toothR: (span(teeth.at(-1)[0])[1] - BLADE_AXIS) * MM_PER_KEY_UNIT,
    topR: (BLADE_AXIS - top) * MM_PER_KEY_UNIT,
    sweepR: sweep + KEY_CLEAR,
    slotDepth: (deepest - BLADE_AXIS) * MM_PER_KEY_UNIT + KEY_CLEAR,
    rootR: rootR + KEY_CLEAR,
    coverY0,
    pivotR,
  }
}

function toothPolygon(theta, toothR, topR) {
  const t = (theta * Math.PI) / 180
  return [
    [-HALF_THICKNESS, -toothR],
    [HALF_THICKNESS, -toothR],
    [HALF_THICKNESS, topR],
    [-HALF_THICKNESS, topR],
  ].map(([x, z]) => [x * Math.cos(t) + z * Math.sin(t), -x * Math.sin(t) + z * Math.cos(t)])
}

function spanAbove(polygon, h) {
  const xs = []
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length]
    if (p[1] >= h) xs.push(p[0])
    if ((p[1] - h) * (q[1] - h) < 0) xs.push(p[0] + ((q[0] - p[0]) * (h - p[1])) / (q[1] - p[1]))
  })
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : null
}

function toothSpans(geo, direction) {
  const spans = []
  for (let i = 0; i <= 3600; i++) {
    const theta = direction * i * 0.1
    spans.push({ theta, s: spanAbove(toothPolygon(theta, geo.toothR, geo.topR), BOLT.bottom) })
  }
  return spans
}

function boltStroke(geo) {
  const spans = toothSpans(geo, 1).filter(({ s }) => s)
  if (!spans.length) throw new Error("The tooth never reaches the bolt")
  const reach = Math.max(...spans.map(({ s }) => s[1])) + CLEAR
  for (let gap = 0; gap < 3; gap += 0.05) {
    const right = spans[0].s[1] + CLEAR + gap
    const travel = reach - right
    const notch = [-travel - right, right]
    let offset = 0
    const fits = spans.every(({ s }) => {
      offset = Math.max(offset, s[1] + CLEAR - right)
      return notch[0] + offset <= s[0] - CLEAR
    })
    if (fits) return { notch, travel }
  }
  throw new Error("No symmetric bolt notch fits the tooth")
}

function boltAt(geo, notch, theta, direction) {
  let offset = direction > 0 ? 0 : geo.travel
  for (const { theta: t, s } of toothSpans(geo, direction)) {
    if (Math.abs(t) > Math.abs(theta) + 1e-9) break
    if (!s) continue
    offset =
      direction > 0
        ? Math.max(offset, s[1] + CLEAR - notch[1])
        : Math.min(offset, s[0] - CLEAR - notch[0])
  }
  return offset
}

async function build(drawingPath, answerId, fontPath, outDir) {
  const wasm = await Module()
  wasm.setup()
  const { CrossSection, Manifold } = wasm
  const font = opentype.parse(fs.readFileSync(fontPath).buffer)
  const parts = JSON.parse(fs.readFileSync(drawingPath, "utf8")).parts
  const geo = analyseKeys(parts, answerId)
  const { notch, travel } = boltStroke(geo)
  geo.travel = travel

  const section = (...contours) => new CrossSection(contours, "Positive")
  const circle = (x, z, r) => CrossSection.circle(r, 96).translate([x, z])
  const outer = section(rect(CASE.x0, CASE.z0, CASE.x1, CASE.z1))
  const screws = (r) => SCREWS.map(([x, z]) => circle(x, z, r)).reduce((a, b) => a.add(b))
  const keyway = (r) =>
    circle(0, 0, r).add(
      section(rect(-HALF_THICKNESS - KEY_CLEAR, -geo.slotDepth, HALF_THICKNESS + KEY_CLEAR, 0)),
    )
  const pegNotch = section(
    rect(-PEG.halfWidth - CLEAR, CASE.z1 - PEG.height - CLEAR, PEG.halfWidth + CLEAR, CASE.z1),
  )

  const layers = []
  geo.wards.forEach((w, i) => {
    if (i > 0)
      layers.push({
        name: `lock-spacer-${i}`,
        y0: geo.wards[i - 1].y1,
        y1: w.y0,
        outline: outer
          .subtract(circle(0, 0, geo.sweepR))
          .subtract(screws(SCREW_CLEAR_R))
          .subtract(pegNotch),
        peg: true,
      })
    layers.push({
      name: i === 0 ? "lock-front" : `lock-ward-${i + 1}`,
      y0: w.y0,
      y1: w.y1,
      outline: outer.subtract(keyway(w.r)).subtract(screws(i === 0 ? SCREW_TAP_R : SCREW_CLEAR_R)),
    })
  })

  const boltLayer = { name: "lock-bolt-frame", y0: geo.wards.at(-1).y1, y1: geo.coverY0 }
  if (geo.tooth[0] < boltLayer.y0 || geo.tooth[1] > boltLayer.y1)
    throw new Error(`Bolt tooth ${geo.tooth} falls outside the bolt layer`)
  const channelTop = BOLT.bottom + BOLT.height + CLEAR
  const lockedRight = STAPLE.tab[0] - CLEAR
  const unlockedRight = lockedRight - travel
  if (travel < MIN_TRAVEL || unlockedRight > STAPLE.lip[0] - CLEAR)
    throw new Error(`Bolt travel ${travel.toFixed(2)} mm is too short to clear the staple lip`)
  if (lockedRight - STAPLE.lip[0] < LIP_OVERLAP) throw new Error("Bolt overlaps the lip too little")
  const boltLeft = BOLT.channelX0 + CLEAR
  if (notch[0] <= boltLeft || notch[1] >= unlockedRight)
    throw new Error("Notch falls outside the bolt")
  const lockedDent = DETENT.x - travel
  if (lockedDent - DETENT.dentR <= boltLeft) throw new Error("Locked detent falls off the bolt")

  const beamBottom = channelTop
  boltLayer.outline = outer
    .subtract(screws(SCREW_CLEAR_R))
    .subtract(circle(0, 0, geo.sweepR))
    .subtract(section(rect(BOLT.channelX0, BOLT.bottom - CLEAR, lockedRight + CLEAR, channelTop)))
    .subtract(
      section(rect(STAPLE.lip[0] - CLEAR, STAPLE.bottom - CLEAR, STAPLE.tab[1] + CLEAR, CASE.z1)),
    )
    .subtract(
      section(
        rect(
          DETENT.beam[0],
          beamBottom + DETENT.beamHeight,
          DETENT.beam[1] + DETENT.gap,
          beamBottom + DETENT.beamHeight + DETENT.gap,
        ),
      ),
    )
    .subtract(
      section(
        rect(
          DETENT.beam[1],
          beamBottom,
          DETENT.beam[1] + DETENT.gap,
          beamBottom + DETENT.beamHeight,
        ),
      ),
    )
    .add(circle(DETENT.x, beamBottom, DETENT.bumpR))
  layers.push(boltLayer)

  const cover = {
    name: "lock-cover",
    y0: geo.coverY0,
    y1: geo.coverY0 + COVER_THICKNESS,
    outline: outer.subtract(screws(SCREW_CLEAR_R)).subtract(circle(0, 0, geo.pivotR)),
  }
  layers.push(cover)

  const stackFront = layers[0].y0
  if (cover.y1 - SCREW_HEAD_DEPTH - SCREW_LENGTH > layers[0].y1 - 1)
    throw new Error("Cover screws do not reach the front plate")

  const boltY = [boltLayer.y0 + CLEAR, boltLayer.y1 - CLEAR]
  const boltOutline = section(rect(boltLeft, BOLT.bottom, unlockedRight, BOLT.bottom + BOLT.height))
    .subtract(section(rect(notch[0], BOLT.bottom - 1, notch[1], geo.toothR + 0.5 + KEY_CLEAR)))
    .subtract(circle(DETENT.x, BOLT.bottom + BOLT.height, DETENT.dentR))
    .subtract(circle(lockedDent, BOLT.bottom + BOLT.height, DETENT.dentR))

  const escutcheonOutline = circle(0, 0, ESCUTCHEON.r)
    .subtract(keyway(geo.rootR))
    .subtract(circle(-ESCUTCHEON.holeX, 0, ESCUTCHEON.holeR))
    .subtract(circle(ESCUTCHEON.holeX, 0, ESCUTCHEON.holeR))

  const place = (solid, y0, thickness) => solid.rotate([90, 0, 0]).translate([0, y0 + thickness, 0])
  const flat = (outline, thickness) => outline.extrude(thickness)

  const coverFlat = SCREWS.map(([x, z]) =>
    Manifold.cylinder(SCREW_HEAD_DEPTH + 0.01, SCREW_HEAD_R, SCREW_HEAD_R, 64).translate([
      x,
      z,
      -0.01,
    ]),
  ).reduce((solid, head) => solid.subtract(head), flat(cover.outline, COVER_THICKNESS))

  const staple = (() => {
    const lidZ = CASE.z1 + FACEPLATE.thickness
    const profile = section(rect(STAPLE.plate[0], lidZ, STAPLE.plate[1], lidZ + STAPLE_PLATE))
      .add(section(rect(STAPLE.tab[0], STAPLE.bottom, STAPLE.tab[1], lidZ + STAPLE_PLATE)))
      .add(section(rect(STAPLE.lip[0], STAPLE.bottom, STAPLE.lip[1], STAPLE.lipTop)))
    const solid = place(profile.extrude(boltY[1] - boltY[0]), boltY[0], boltY[1] - boltY[0])
    const yMid = (boltY[0] + boltY[1]) / 2
    return [STAPLE.plate[0] + 2.5, STAPLE.plate[1] - 2.5].reduce(
      (s, x) =>
        s.subtract(
          Manifold.cylinder(STAPLE_PLATE + 2, STAPLE_SCREW_R, STAPLE_SCREW_R, 48).translate([
            x,
            yMid,
            lidZ - 1,
          ]),
        ),
      solid,
    )
  })()

  const faceplate = (() => {
    const y1 = cover.y1 + 1
    let solid = Manifold.cube([2 * FACEPLATE.x, y1 - FACEPLATE.y0, FACEPLATE.thickness]).translate([
      -FACEPLATE.x,
      FACEPLATE.y0,
      CASE.z1,
    ])
    for (const layer of layers.filter((l) => l.peg))
      solid = solid.add(
        Manifold.cube([2 * PEG.halfWidth, layer.y1 - layer.y0 - 2 * CLEAR, PEG.height]).translate([
          -PEG.halfWidth,
          layer.y0 + CLEAR,
          CASE.z1 - PEG.height,
        ]),
      )
    const yMid = (FACEPLATE.y0 + y1) / 2
    for (const x of [-FACEPLATE.screwX, FACEPLATE.screwX])
      solid = solid
        .subtract(
          Manifold.cylinder(
            FACEPLATE.thickness + 2,
            FACEPLATE.screwR,
            FACEPLATE.screwR,
            48,
          ).translate([x, yMid, CASE.z1 - 1]),
        )
        .subtract(
          Manifold.cylinder(
            FACEPLATE.screwR + 0.01,
            FACEPLATE.screwR,
            FACEPLATE.sinkR,
            48,
          ).translate([x, yMid, CASE.z1 + FACEPLATE.thickness - FACEPLATE.screwR]),
        )
    return solid.subtract(
      Manifold.cube([
        STAPLE.tab[1] - STAPLE.lip[0] + 2 * CLEAR,
        boltY[1] - boltY[0] + 2 * CLEAR,
        FACEPLATE.thickness + 2,
      ]).translate([STAPLE.lip[0] - CLEAR, boltY[0] - CLEAR, CASE.z1 - 1]),
    )
  })()

  const boltFlat = flat(boltOutline, boltY[1] - boltY[0])
  const boltPlaced = (offset) =>
    place(boltFlat, boltY[0], boltY[1] - boltY[0]).translate([offset, 0, 0])
  const fixed = [
    ...layers.map((l) => place(flat(l.outline, l.y1 - l.y0), l.y0, l.y1 - l.y0)),
    place(flat(escutcheonOutline, ESCUTCHEON.thickness), 0, ESCUTCHEON.thickness),
  ]
  fixed[layers.indexOf(cover)] = place(coverFlat, cover.y0, COVER_THICKNESS)
  const fixedSolid = fixed.reduce((a, b) => a.add(b))

  const keyFrame = [
    0,
    0,
    1,
    0,
    0,
    -1,
    0,
    0,
    1,
    0,
    0,
    0,
    -HALF_THICKNESS,
    -COLLAR_FACE * MM_PER_KEY_UNIT,
    BLADE_AXIS * MM_PER_KEY_UNIT,
    1,
  ]
  const keys = parts.map((p) => ({
    part: p,
    solid: keySolid(CrossSection, p, font).transform(keyFrame),
  }))
  const overlap = (a, b) => a.intersect(b).volume()

  const report = []
  for (const { part, solid } of keys) {
    for (let dy = 0; dy <= 45; dy += 1) {
      const v = overlap(solid.translate([0, -dy, 0]), fixedSolid.add(boltPlaced(0)))
      if (v > 1e-3)
        throw new Error(`${part.text} collides while inserted ${dy} mm short (${v.toFixed(3)} mm3)`)
    }
    for (const direction of [1, -1]) {
      const start = direction > 0 ? 0 : travel
      let stuck = null
      for (let theta = TURN_STEP; theta <= 360; theta += TURN_STEP) {
        const offset = part.id === answerId ? boltAt(geo, notch, theta, direction) : start
        const turned = solid.rotate([0, direction * theta, 0])
        const v = overlap(turned, fixedSolid.add(boltPlaced(offset)))
        if (v > 1e-3) {
          stuck = theta
          break
        }
      }
      report.push({ key: part.text, direction: direction > 0 ? "lock" : "unlock", stuck })
      if (part.id === answerId && stuck !== null)
        throw new Error(
          `${part.text} jams at ${stuck} degrees (${direction > 0 ? "locking" : "unlocking"})`,
        )
      if (part.id !== answerId && (stuck === null || stuck > WRONG_KEY_LIMIT))
        throw new Error(`${part.text} turns past ${WRONG_KEY_LIMIT} degrees`)
    }
  }
  const finalLock = boltAt(geo, notch, 360, 1)
  const finalUnlock = boltAt(geo, notch, 360, -1)
  if (Math.abs(finalLock - travel) > 1e-6 || Math.abs(finalUnlock) > 1e-6)
    throw new Error(`Bolt ends at ${finalLock} / ${finalUnlock}, expected ${travel} / 0`)

  const stapleLocked = overlap(staple.translate([0, 0, 1]), boltPlaced(travel))
  if (stapleLocked < 1e-3) throw new Error("Locked bolt does not hold the staple")
  for (let dz = 0; dz <= 20; dz += 0.5) {
    const v = overlap(staple.translate([0, 0, dz]), fixedSolid.add(boltPlaced(0)))
    if (v > 1e-3) throw new Error(`Unlocked staple collides ${dz} mm up`)
  }
  if (overlap(staple, fixedSolid.add(boltPlaced(travel)).add(faceplate)) > 1e-3)
    throw new Error("Staple collides in the locked position")
  if (overlap(faceplate, fixedSolid.add(boltPlaced(travel))) > 1e-3)
    throw new Error("Faceplate collides")

  const printParts = [
    ...layers.map((l) => [
      l.name,
      l === cover ? coverFlat.rotate([0, 180, 0]) : flat(l.outline, l.y1 - l.y0),
    ]),
    ["lock-bolt", boltFlat],
    ["lock-escutcheon", flat(escutcheonOutline, ESCUTCHEON.thickness)],
    ["lock-staple", staple.rotate([-90, 0, 0])],
    ["lock-faceplate", faceplate.rotate([180, 0, 0])],
  ]
  fs.mkdirSync(outDir, { recursive: true })
  for (const [name, solid] of printParts) {
    const pieces = solid.decompose().length
    if (pieces !== 1) throw new Error(`${name} has ${pieces} separate pieces`)
    const bb = solid.boundingBox()
    const onBed = solid.translate([0, 0, -bb.min[2]])
    fs.writeFileSync(path.join(outDir, `${name}.stl`), stlBinary(onBed.getMesh()))
    const size = bb.max.map((m, i) => (m - bb.min[i]).toFixed(1)).join(" x ")
    console.log(`${name}.stl  ${size} mm`)
  }
  const assembled = Manifold.compose([...fixed, boltPlaced(travel), staple, faceplate])
  fs.writeFileSync(path.join(outDir, "lock-assembled.stl"), stlBinary(assembled.getMesh()))

  for (const r of report)
    console.log(
      `${r.key} ${r.direction}: ${r.stuck === null ? "turns freely" : `stuck at ${r.stuck} degrees`}`,
    )
  const bb = fixedSolid.add(faceplate).boundingBox()
  console.log(
    `bolt travel ${travel.toFixed(2)} mm; case ${(CASE.x1 - CASE.x0).toFixed(0)} x ${(CASE.z1 - CASE.z0).toFixed(0)} mm, stack depth ${stackFront.toFixed(1)}-${cover.y1.toFixed(1)} mm from the escutcheon face; overall ${bb.max.map((m, i) => (m - bb.min[i]).toFixed(1)).join(" x ")} mm`,
  )
  console.log(
    `layers: ${layers.map((l) => `${l.name} ${l.y0.toFixed(2)}-${l.y1.toFixed(2)}`).join(", ")}`,
  )
}

build(...process.argv.slice(2))
