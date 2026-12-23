import fs from "node:fs"
import path from "node:path"
import Module from "manifold-3d"
import opentype from "opentype.js"
import { keySolid, stlBinary } from "./stl-geometry.mjs"

async function build(drawingPath, fontPath, outDir) {
  const wasm = await Module()
  wasm.setup()
  const font = opentype.parse(fs.readFileSync(fontPath).buffer)
  const drawing = JSON.parse(fs.readFileSync(drawingPath, "utf8"))
  fs.mkdirSync(outDir, { recursive: true })
  for (const part of drawing.parts) {
    const key = keySolid(wasm.CrossSection, part, font)
    const out = path.join(outDir, `${part.id}.stl`)
    fs.writeFileSync(out, stlBinary(key.getMesh()))
    const bb = key.boundingBox()
    console.log(
      out,
      `${(bb.max[0] - bb.min[0]).toFixed(1)} x ${(bb.max[1] - bb.min[1]).toFixed(1)} x ${(bb.max[2] - bb.min[2]).toFixed(1)} mm`,
      `genus ${key.genus()}`,
    )
  }
}

build(process.argv[2], process.argv[3], process.argv[4])
