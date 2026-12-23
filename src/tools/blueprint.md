# Blueprint

Requirements for blueprint drawings and the generators in this folder. Current drawings:

- A2: [pokladna.svg](../pokladna/pokladna.svg), texts in [pokladna.json](../pokladna/pokladna.json).
- A4: [pokladna-a4.svg](../pokladna/pokladna-a4.svg), texts in [pokladna-a4.json](../pokladna/pokladna-a4.json).
- A4: [pet-klicu-a4.svg](../pet-klicu/pet-klicu-a4.svg), parts in [pet-klicu-a4.json](../pet-klicu/pet-klicu-a4.json). 3D models of the same keys, 2 mm thick: [stl/](../pet-klicu/stl/).

Both pokladna drawings show the same parts, top to bottom:

| Label                         | Kind       | STL                      | Shape                                                                             |
| ----------------------------- | ---------- | ------------------------ | --------------------------------------------------------------------------------- |
| `VÝPOČETNÍ JÁDRO TYPU J.U.J.` | `cylinder` | `pokladna(29).stl`       | Ø19.8 x 39.8 mm cylinder, Ø4.4 through-hole                                       |
| `BINÁRNÍ KÓDOVAČ`             | `plate`    | `Brave Gaaris-Leelo.stl` | 60 x 85 x 2 mm plate, 104 holes Ø3.2 (8 x 13), 1 mm deep groove linking the holes |

The key drawing shows the five keys of the riddle (`content/shadow/five-keys-riddle.md` in the `important` repo). The keys are drawn from shapes in [keys.mjs](../pet-klicu/tools/keys.mjs) and the STLs come from the same shapes, so the drawing breaks these rules below: one view each (top, the only view showing every attribute); no part label, view icon or dimensions; lowercase list text and Tahoma head text; head centers off grid intersections. Layout: keys hanging (head up, tip down) in rows of 2, 2 and 1 in the order of `parts` in the JSON (shuffled so no key sits at its place in the riddle's solution), tops aligned per row, 10 mm between rows; 15 mm between content and the ruler strip or main frame; the second column ends at least 15 mm from the right frame. Every key is exactly 30 x 70 mm: each head is scaled to 30 mm across and stretched along the key to reach 70 mm, growing away from the blade, with its edges and top on grid lines (the second column snaps left, rows snap down); the ring hole and the engraved text (regular Tahoma, 5.6 mm) sit in the head, both upright. Beside each key's blade, starting 5 mm below the row's longest head and in line with the head's right edge, a bulleted list of its color, head, ring hole, cuts and text in lowercase Czech (the text itself as on the key), 2.8 mm text on 4.5 mm lines, mapped from the JSON values in `keys.mjs`. Each part in the JSON sets `color`, `hole`, `text`, `cuts` and `bow` with the riddle's English values.

## Output

- Paper sizes:

  | Paper | Orientation | Sheet (mm) | Main frame (mm) |
  | ----- | ----------- | ---------- | --------------- |
  | A2    | landscape   | 594 x 420  | 580 x 410       |
  | A4    | portrait    | 210 x 297  | 200 x 290       |

- SVG size in mm, `viewBox` in tenths of a mm - 10 user units = 1 mm.
- Everything except the sheet, frame and title block size is the same on every paper.
- Printed with white ink on blue paper.

## Color

- Blue background, white lines and text. Only exception: grid lines are light blue (`#6f8fbf`) for lower contrast.
- Background lives in its own `paper` group so it can be hidden for print.
- No opacity or grey tints - white ink prints solid or not at all. The light-blue grid needs its own ink.

## Projection

- Flat orthographic views, no perspective - a cube draws as a square.
- Scale 1:1, so the grid and the ruler measure the object directly.
- Circle centers sit on a grid intersection (a corner of a grid square). Axes of round objects sit on a grid line.
- Three views of each object: top, front, side.
- Parts stack top to bottom, starting in the top-left corner of the drawing area, two grid squares (10 mm) apart.
- Views of one part in one row: front, side, top. Top edges aligned. When the next view would cross the right outer gap, it wraps to a new row below (e.g. the plate's top view on A4).
- Part label above its first icon row: 4.8 mm bold text, 0.5 mm letter spacing, left-aligned with the leftmost content.
- Each view is marked by an icon instead of a text label: cube outline as a hexagon 5 mm wide and 5 mm tall (one grid square) above the view, the viewed face filled white, no arrows. Centered on the view axis; top and bottom corners sit on grid intersections.
- Views come from the 3D model (STL): outline plus sharp edges (surfaces meeting at more than 30°). Curved surfaces show outline only.
- No center lines (dash-dot).
- No hidden edges - only what is visible from the view direction.

## Spacing

- Outer gap between content and the main frame or the ruler strip: two grid squares (10 mm) on A2, one grid square (5 mm) on A4.
- Standard gap is one grid square (5 mm), horizontally and vertically: label to icon, between views, icon to view, view to dimension line, view to dimension text.
- Dimension lines sit on grid lines. No extension lines - only the arrow line.
- Arrow line sits between the object and the number: width numbers below their arrow line, height numbers left of it.
- Inner diameters (holes) use a 45° leader through the center: arrows touch the hole edge from outside, the upper-right leader ends 5 mm outside the object with a horizontal shoulder carrying the number. Repeated holes get one leader on the top-right hole, without a count.
- Dimensions too short for arrows inside (e.g. 2 mm thickness) get arrows outside, pointing in.
- Plate extras on the top view:
  - Groove width: leader from the top groove's upper edge, up-left at 45° to 5 mm above the plate, number on a shoulder to the left. The leader picks the leftmost spot that clears every hole by 0.4 mm.
  - Bottom-right hole position: center-to-right-edge and center-to-bottom-edge dimensions inside the plate, with 2 mm arrows (`arrow-small` marker) and 2.5 mm text because the corner is only ~5 mm wide.

## Sheet

- Main frame centered on the sheet, 1 mm thick (size per paper, see Output).
- Ruler strip on the left side of the main frame, 15 mm wide, closed by a full-height 0.5 mm separator line. No grid inside the strip.
- Ruler: 200 mm, vertical, counting upward from 0 at the bottom, 5 mm above the main frame's bottom line. Ticks hang left off the separator line.
  - Centimeter: 6 mm tick, 0.5 mm thick, numbered 0-20, `[CM]` label above 20, horizontally centered in the strip.
  - Half centimeter: 3.5 mm tick, 0.35 mm thick.
  - Millimeter: 2 mm tick, 0.2 mm thick.
- Square grid inside the main frame, right of the ruler strip: 5 x 5 mm squares, 0.2 mm lines.
- Title block in bottom-right corner: title row, then two rows in two columns - scale, date / sheet size, code. `LABEL:` left-aligned, value right-aligned, one line per cell. Title left-aligned with the cell labels. On A4, text is centered vertically on its capital height (accents stick out above).

  | Paper | Size (mm) | Rows (mm)  | Title text | Cell text                   | Text to border |
  | ----- | --------- | ---------- | ---------- | --------------------------- | -------------- |
  | A2    | 140 x 50  | 20, 15, 15 | 10 mm bold | 5.6 mm bold, 0.5 mm spacing | 5 mm           |
  | A4    | 90 x 30   | 10, 10, 10 | 6 mm bold  | 4 mm bold, 0.3 mm spacing   | 2.5 mm         |

- Date as year and month: `YYYY-MM`.

## Generating

```mermaid
flowchart LR
  stl[STL model] --> edges[tools/stl-edges.mjs<br>visible edges per view]
  edges --> build[tools/build.mjs<br>layout, dimensions, icons]
  json[drawing JSON<br>parts, title block] --> build
  kinds[tools/parts.mjs<br>measure + dimensions per shape] --> build
  tpl[tools/sheet.mjs<br>tools/title-block-*.svg] --> build
  build --> svg[drawing SVG]
```

Run from the repo root:

```sh
node src/tools/build.mjs src/pokladna/pokladna.json <path-to>/pokladna.stl <path-to>/binarni-kodovac.stl
```

- Pokladna STLs are not stored here - pass one path per part, in the order of `parts` in the JSON. Units are assumed mm, Z up, front view looking along +Y, side view from +X.
- The drawing JSON sets the output file name, the paper (`A2` or `A4`), the parts (`id`, `kind`, `label`) and the title block values (`{{title}}`, `{{scale}}`, `{{date}}`, `{{code}}` in `title-block-a2.svg` / `title-block-a4.svg`). `{{format}}` comes from the paper.
- `sheet.mjs` holds the paper sizes and draws the sheet parts: grid, frame, ruler, arrow marker, view icon, title block. Add a paper size there.
- `parts.mjs` holds the part kinds - how each shape is measured and dimensioned. `cylinder`: diameter, height, hole. `plate`: width, length, thickness, hole, groove width (sampled from the top surface), bottom-right hole position. A new shape needs a new kind.
- `build.mjs` does the layout: stacking parts, rows, wrapping, icons.
- Keys: `node src/pet-klicu/tools/keys.mjs src/pet-klicu/pet-klicu-a4.json` - no STL arguments.
- Key STLs: `node src/pet-klicu/tools/key-stl.mjs src/pet-klicu/pet-klicu-a4.json <path-to>/tahoma.ttf src/pet-klicu/stl` - same shapes as the drawing, 2 mm thick, ring hole cut through, text engraved 0.5 mm, no blade groove (too narrow to print). Needs the `manifold-3d` and `opentype.js` dev dependencies.
- Riddle drawings: `node src/pet-klicu/tools/riddle-keys.mjs src/pet-klicu/pet-klicu-a4.json <path-to-important>/content/shadow/five-keys-riddle.md` - redraws the colored keys under the riddle's `**A**` to `**E**` headings from the same shapes, lying flat; key colors live in `riddle-keys.mjs`.
- Lock STLs: `node src/pet-klicu/tools/lock-stl.mjs src/pet-klicu/pet-klicu-a4.json klic-b <path-to>/tahoma.ttf src/pet-klicu/stl/lock` - a warded lock only the given key opens, built from the same key shapes; design, parts and box fitting in [key-lock-design.md](../pet-klicu/key-lock-design.md).

## Line weights

| Use             | Width (mm)                          | Style             |
| --------------- | ----------------------------------- | ----------------- |
| Main frame      | 1                                   | solid             |
| Visible outline | 0.5 (0.25 for small objects at 1:1) | solid             |
| Detail          | 0.35                                | solid             |
| Dimension       | 0.25                                | solid, arrowheads |
| Grid            | 0.2                                 | solid, light blue |

## Text

- Czech, uppercase, monospace.
- Title block labels: `MĚŘÍTKO`, `FORMÁT`, `DATUM`, `KÓD`.
- Dimensions in mm at real-world size, drawn at stated scale.
