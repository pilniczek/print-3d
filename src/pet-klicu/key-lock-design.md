# Key lock design

A 3D-printed warded chest lock that only key 8FUT (castle cuts) of the five keys riddle (`content/shadow/five-keys-riddle.md` in the `important` repo) opens. It sits in a mortise cut down from the top edge of a treasure box's front wall; a bolt slides through a staple hanging from the lid.

## Requirements

- Only 8FUT turns the lock; the other four keys go in but cannot turn.
- The key comes out in both the locked and the unlocked state, so the box stays locked without a key in it.
- Printed on FDM with a 0.4 mm nozzle: 0.3 mm clearance between moving parts, 0.4 mm around the key.
- Front wall is thicker than the key, so the lock is mortised: a slot cut down from the wall's top edge, close to the outer face.
- Output: one STL per part plus one STL of the assembled lock, generated from the same key geometry as the key STLs in [stl/](stl/).

## Mechanism

```mermaid
flowchart LR
  insert[Insert key<br>cut edge down] --> turn{Turn}
  turn -->|wrong key| stuck[Teeth hit a ward plate<br>before 30 degrees]
  turn -->|8FUT| clear[Notches clear all three wards]
  clear --> bolt[Tip tooth sweeps over the top<br>and pushes the bolt sideways]
  bolt --> detent[Spring catch holds the bolt]
  detent --> remove[Turn back to start,<br>pull the key out]
```

- The key turns about the blade's centre line, which ends in the blade tip; the tip runs in a pivot hole in the back cover.
- All keys share the blade outline, so all of them pass the keyhole. They differ only in the cut edge, so the lock reads the cut edge only.
- Three ward plates cross the key's path at the depths where 8FUT has notches. Each plate has a round opening sized to the notched blade plus clearance, and a slot at the insertion angle so every key can slide in.
- Near the tip, where 8FUT has a full tooth, the tooth passes over the top of its circle once per turn, catches a notch in the bolt and pushes the bolt sideways. A full clockwise turn locks, a full counter-clockwise turn unlocks.
- The lid staple is a plate with a hooked tab that drops into a slot in the top of the case; locked, the bolt slides over the hook's lip, so the lid cannot lift.

## Key geometry the lock reads

Depths are measured from the surface the key's collar rests on (the outer face of the escutcheon). Radii are from the turning axis.

| Feature of 8FUT             | Depth (mm)  | Radius (mm)            |
| --------------------------- | ----------- | ---------------------- |
| Notch 1                     | 7.9 - 12.2  | 3.2 to the notch floor |
| Notch 2                     | 16.5 - 20.7 | 3.2                    |
| Notch 3                     | 25.0 - 29.3 | 3.2                    |
| Tip tooth (drives the bolt) | 29.3 - 33.6 | 6.8                    |
| Blade tip (pivot)           | 33.6 - 38.4 | 0                      |

The generator derives these from `keyPieces()` in [tools/keys.mjs](tools/keys.mjs), not from this table, so the wards follow the key if the riddle changes. A ward's opening is the notch radius, widened for the blade's 2 mm thickness, plus 0.4 mm.

## Parts

The case is a stack of flat plates held by four M3 screws, so every part is a 2D outline extruded to its thickness and prints flat without supports. All STLs are in [stl/lock/](stl/lock/), in print orientation.

| STL                                      | Part        | Contents                                                                                   |
| ---------------------------------------- | ----------- | ------------------------------------------------------------------------------------------ |
| `lock-front.stl`                         | Front plate | Keyhole; doubles as ward 1; tapped holes for the four screws                               |
| `lock-spacer-1.stl`, `lock-spacer-2.stl` | Spacers     | Round chamber for the turning teeth; top notch for a faceplate peg                         |
| `lock-ward-2.stl`, `lock-ward-3.stl`     | Wards       | Keyhole sized to 8FUT's notches                                                            |
| `lock-bolt-frame.stl`                    | Bolt frame  | Bolt channel, well for the staple hook, flexure spring catch with a bump                   |
| `lock-cover.stl`                         | Back cover  | Pivot hole for the key tip; counterbores for the screw heads                               |
| `lock-bolt.stl`                          | Bolt        | Notch for the tip tooth, two dents for the spring catch                                    |
| `lock-faceplate.stl`                     | Faceplate   | Covers the mortise at the wall's top edge; pegs locate the stack; slot for the staple hook |
| `lock-staple.stl`                        | Lid staple  | Plate screwed under the lid, with the hooked tab                                           |
| `lock-escutcheon.stl`                    | Escutcheon  | Front trim ring over the 16 mm hole, with the keyhole; the collar stops on it              |
| `lock-assembled.stl`                     | Assembly    | All parts in place, locked, no key                                                         |

Case: 46 mm along the wall, 28 mm tall, plates from 8.3 to 42.0 mm behind the escutcheon face. Hardware: 4 M3 x 30 screws through the stack from the cover into the front plate, 2 countersunk wood screws for the faceplate, 2 wood screws for the staple, glue or 2 small screws for the escutcheon.

## Box fitting

Measured from the wall's outer face (the escutcheon adds 2 mm in front of it):

- Mortise slot from the wall's top edge: 46.5 mm wide, 34.2 mm deep (front to back), 30.5 mm down (28 mm of case under the 2.5 mm faceplate rebate); its front face 6.3 mm behind the outer face.
- Rebate around it for the faceplate: 52 x 39 mm, 2.5 mm deep, starting 2 mm behind the outer face, so the faceplate sits flush with the top edge.
- Keyhole axis 19.5 mm below the top edge, centred on the slot; drill a 16 mm hole through the skin there.
- Staple: its plate recessed 2 mm into the lid underside; the hook 13.5 to 16.5 mm right of the keyhole axis (seen from the front), centred 31 mm behind the outer face.

## Code

- [tools/stl-geometry.mjs](tools/stl-geometry.mjs): outline-to-polygon and STL-writing helpers plus the key solid, shared by `key-stl.mjs` and `lock-stl.mjs`.
- [tools/lock-stl.mjs](tools/lock-stl.mjs): derives wards, bolt and stack from the answer key, builds the lock STLs and runs the checks below; it writes nothing when a check fails. Command in [src/tools/blueprint.md](../tools/blueprint.md).

## Verification

Run by `lock-stl.mjs` on every build:

1. Only 8FUT turns: each key STL is placed in the keyhole and turned 0 - 360 degrees both ways in 5 degree steps, intersecting it with case, cover, wards and bolt. 8FUT must have zero overlap except its contact with the bolt notch; every other key must collide with a ward before 30 degrees. The angle each key stops at is printed.
2. The bolt moves: following 8FUT's turn, the tooth catches the notch and moves the bolt far enough to cover the staple hook's lip, and back on the reverse turn. Locked, lifting the staple hits the bolt; unlocked, the staple lifts out freely.
3. The key comes out: at 0 degrees every key slides out without overlap.
4. Clearances: at least 0.3 mm between moving parts and 0.4 mm around the key; each STL is one solid.
5. Renders of the assembly and of 8FUT at 0, 90, 180 and 270 degrees, checked by eye.

Last run: the four wrong keys jam within 5 degrees in both directions; 8FUT turns freely both ways and moves the bolt 6.86 mm.

Not covered: real print tolerances and the spring catch's force, which need a test print.
