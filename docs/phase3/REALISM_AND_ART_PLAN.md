# Making the world feel real: references, what is missing, and the plan (2026-12-02)

Written before any new buildings are made. The request: the earlier maps lack realism, art, texture and design, and the world should feel real even though Catopia is an indie game. So the next step is to study what the best games of this style do, compare our maps with that honestly, and agree a standard on one small slice before the standard is applied to everything.

## 1. What the reference images show

The folder `references/map1/ref images/` holds 14 images; I looked at 8 of them in detail (the other 6 are not yet studied). They are all of one look, the "HD-2D" of Octopath Traveler: crisp pixel-detail sprites and textures on real 3D scenery, under modern lighting and a strong tilt-shift lens. What I see in them:

| Quality | What the references do |
|---|---|
| **Texture detail** | Every surface is dense, chunky pixel texture with lots of small variation: individual bricks of different shades, cobbles each with its own highlight and shadow, roof tiles in rows with lit edges, plaster that is stained and patched. No large flat colour anywhere. |
| **Materials read as materials** | Wet stone is dark and cool, sunlit sandstone is warm and bright, wood has grain and worn edges, metal has a hot highlight. Trim (cornices, door frames, window surrounds, string courses) is a different, lighter or darker material from the wall. |
| **Colour: cool against warm** | A scene is built on one dominant cool or warm colour, with a small amount of its opposite as the point of interest: blue stone with amber windows and orange braziers; golden courtyard with blue shadows. |
| **Light is a subject** | Lit windows with arched shapes, flames in bowls on plinths, candles on the ground, a blue fire as the centrepiece. Shadows are long and soft and fall across the ground in shapes. Light pools, so the picture has bright and dark areas on purpose. |
| **Depth** | Layers: blurred foreground (a branch, a fence post), sharp middle where the characters are, blurred background. The blur band is strong; it makes buildings read as miniatures. |
| **Air** | Floating motes and embers, mist, bloom around lights, a soft vignette. |
| **Density and composition** | Streets and squares are full of things placed for a reason: barrels, crates, market stalls, benches, braziers, statues on plinths, fences, stairs with balustrades, trees framing the edges. Paths and stairs lead the eye to the focal point (a doorway, a fountain). |
| **Architecture** | Real structure: balustrades with balusters, buttresses, pointed arches, rose windows, dormers, chimneys, gables with timber framing, tiled roofs with ridge caps and overhanging eaves, plinths and steps. Every building is different from its neighbour. |

## 2. Where Catopia is now, honestly

From the screenshots of the village, the beach and Gloomwhisk, measured against that table:

- **Textures:** the ground and walls tile one small texture with one colour per surface; the stone is a repeated brick with a flat colour on top. No stains, cracks, moss, wet patches, or colour drift across large areas. This is the biggest gap.
- **Materials:** a wall, its trim and its roof differ in colour but not in material. Few lit edges, no wear.
- **Light:** one warm or cool wash per mood; little pooled light, no light shafts; fires and windows glow, but there are few of them.
- **Density:** large areas of bare ground (the forest road, the courtyard, the beach's open sand). Too few small things.
- **Architecture:** modular pieces in stock models and my code-built castle are correct in shape but plain: no balustrades, no timber framing, few chimneys and dormers on the castle, no eaves or ridge caps on most roofs.
- **What is already right:** the tilt-shift blur, bloom and vignette, the pixel-locked cat, fireflies, the lamps' halos, shadows, and the moonlit mood. These are in the reference style already; the work is in what is *in* the scene.

## 3. The plan, in order

1. **Agree the standard on one slice first.** Rebuild one village cottage and one corner of the Gloomwhisk courtyard to the standard below, shoot them at the game's camera, put them next to the matching reference images, and only then roll the standard out. Nothing else new is built until that slice is approved.
2. **Texture pass (the biggest win).**
   - Four to six variants per surface (brick, cobble, roof tile, plaster, planks), drawn at the game's own pixel size, with highlights on the top and left edges and shadow on the bottom and right of each unit, so they read as hand-placed.
   - A trim sheet (cornice, sill, lintel, plinth, string course, door frame) so trim is a different material from the wall.
   - Large-scale variation in the surface shader: a slow colour drift in world space, darker and mossier toward the base of walls, lighter on top edges, stains under windows and eaves.
3. **Baked occlusion and contact shadow.** Darken vertices where parts meet (the foot of a wall, under an eave, inside a doorway) when the geometry is built, and add a soft contact shadow under props. Cheap, and it is a large part of why the references look solid.
4. **Decals and clutter.** Cracks, moss, leaves, puddles, puddle highlights, paper scraps, grass tufts, flowers, small stones, instanced in a few draw calls and placed with rules (more at walls and edges, fewer on the main path).
5. **Light as a subject.** More windows, braziers, candles and lanterns placed deliberately; cool fill with warm accents in every scene; pools of light on the ground; an optional few cheap light shafts through windows and gaps; fire that flickers.
6. **Architecture detail pass.** Balustrades along terraces and stairs, timber-framed gables, chimneys and dormers on the castle halls, eaves and ridge caps, buttress variety, door canopies, hanging signs, window shutters; a different roofline for every building.
7. **Composition rules** for every scene: a focal point; a lead-in path; a blurred foreground frame at one corner; props in groups of 3 to 5 with one larger anchor; no open ground wider than about 6 units without something on it.

## 4. Assets: what to look at before building, and the rules

No asset has been downloaded or imported. The project rule stands: inspect what is in the repository first, check source, author, licence, format and size, and never claim a licence check that was not done.

- **Textures** (best fit for the pixel look, after re-drawing them to the game's pixel size): ambientCG and Poly Haven. Their own pages say all assets are CC0 ([ambientCG licence](https://docs.ambientcg.com/license), [Poly Haven FAQ](https://polyhaven.com/faq)). The idea is to take them as *reference and as a base to repaint*, not to paste photographic textures on the models (that would clash with the sprites).
- **Models:** Kenney and Quaternius packs are described as CC0 by secondary sources only; I could not check their own licence pages, so each pack's page must be read before any import, and nothing imported wholesale. Models only where they are better than what can be built in code (for example a handful of props).
- **The throne:** needs a hand-made model. Blender is not installed on this machine.
- **Record keeping:** every imported file goes into `docs/ASSET_CATALOG.md`, `docs/ASSET_LICENSES.md` and the compatibility report, as the project rules say.

## 5. What others do (sources read)

- On the HD-2D recipe: Square Enix's producer says pixel characters on a 3D background is the idea but not the whole look; palette, lighting, depth of field and "how much grainy pixel texture shows" are the dials ([Nintendo Life](https://www.nintendolife.com/news/2022/05/triangle-strategy-producers-talk-hd-2d-and-why-other-devs-havent-used-it), [Wikipedia: HD-2D](https://en.wikipedia.org/wiki/HD-2D)). One developer write-up puts the sprites through the deferred lighting pass so they respond to scene light ([DEV Community](https://dev.to/gaurav_de/creating-an-hd-2d-rendering-pipeline-on-dx12-205k)).
- On believable stylised environments: plan tiling textures and trim sheets before modelling; use hand-painted textures with extra darkening where occlusion is needed; vertex painting, decals and a shared material to keep draw calls low ([80.lv: medieval market guide](https://80.lv/articles/medieval-market-a-detailed-guide-on-stylized-environment-art-in-unreal-engine), [80.lv: hand-painted harbor](https://80.lv/articles/creating-hand-painted-3d-harbor-scene-designed-around-gameplay/), [80.lv: stylized mausoleum](https://80.lv/articles/creating-stylized-mausoleum-from-modular-parts/)).
- On cameras: see the camera section of `DETAIL_PLAN.md`.

The search results were summaries and snippets, not whole articles; the articles named above are worth reading in full before the texture pass.

## 6. What needs your decision

- Which references matter most (the blue night courtyard, the golden village square, the cobbled market, the interiors)? I would take the blue courtyard (image 1) for Gloomwhisk, the golden village (images 2 and 4) for Little Errand, and the dark brick rooms (images 6 and 8) for interiors.
- Whether to go ahead with the one-slice standard (step 1) now.

## 7. The slice, built (2026-12-02)

What was done first, as agreed, on one cottage and one courtyard corner of Gloomwhisk (nothing else was changed), shot at the game's own camera.

**Done** (in `castle-geometry.ts`, `render/weathering.ts`, `map/castle.ts`):
- **Weathering shader** for stone, plaster, roofs and wood: a slow drift of shade and warmth across a building, a damp, darker, mossy foot to every wall, grimy streaks down from ledges. It knows the ground height under each part (a per-vertex `ground` value), so it is right on every level of the hill. Colour only; the pixel texture underneath is untouched. (Applies to the whole castle now, not only the slice.)
- **Roofs in courses:** every roof slope is cut into overlapping rows of tiles, each a different shade, with a lit lip at its lower edge (keep and chapel roofs too).
- **A cottage** to the standard: rough stone footing of varied stones, smooth plaster in two shades, a timber frame with braces, a pitched tiled roof with eaves, ridge cap, barge boards and a chimney with pots, a plank door with iron straps under a hood on brackets, a stone surround and step, a lit window with glazing bars, a stone sill, a flower box and shutters (one open), a wall lantern that glows, a log pile, ivy, moss on the roof. About 2 000 triangles.
- **A stone balustrade** (pillars with ball finials, turned balusters, rails) round the garden beds in the courtyard corner, solid but walk-roundable.
- **Litter on the ground:** leaves, stones, grass tufts, cracks in the paving, moss, scraps, spread by a seeded rule over patches; each kind only on ground it belongs on (cracks and moss on stone, tufts on grass), never in water.
- **Light:** the cottage's window and lantern glow, and a brazier at the corner.

**Checked:** 17 tests in `gloomwhisk-castle.test.ts` (the cottage is solid and faces the square, is built with parts in every material and a sensible triangle count, roofs are in courses of many shades, parts carry their ground height, litter is the same every time and never in water, the balustrade blocks and can be walked round); screenshots from the running game of the cottage and the corner.

**Honest comparison with the references:** better, not there yet.
- The cottage now has real structure and a lit, lived-in front; the courtyard corner has depth and small things. Both are clearly richer than before.
- Still missing against the references: the **pixel texture** itself (our brick, plaster and tiles are still the old tile or flat colour, not the dense chunky per-brick, per-tile texture of the references: this is the biggest remaining gap and the next step, step 2 of the plan); **pooled light and long shadows** (the night scene is a blue wash with a few warm spots); a **blurred foreground frame**; denser props around the cottage (a cart, a bench, crates, hanging washing). The plaster reads grey-lilac at night because of the blue light.

**Next (needs your word):** the texture pass (variants of brick, cobble, tile and plaster drawn at the game's pixel size, and a trim sheet), then judge the slice against the references again.

## 8. The texture pass (2026-12-02)

**Done** (`render/pixel-textures.ts`, used by every building that has the brick, stone, plaster, wood or roof surface, so it reaches the village and the beach too, wherever stock pieces use those surfaces):
- All five surface detail maps are now **128 texels square** (were 64), so a pattern repeats only every three units and the repetition is hard to spot.
- **Brick and stone** share one block painter: courses of different heights, blocks of different lengths and tones, one block in nine a darker old stone and one in nine a paler replacement; a lit top and left edge, a shaded bottom and right, a dark recessed mortar line (mossy near the bottom of the tile), grain, chipped corners, hairline cracks, and a darkening toward each block's foot as if water had run down it.
- **Plaster:** speckle, soft blotches, long streaks and water stains that fade as they run down, branching cracks, and ragged patches where the plaster has come away and the stone shows through, with a pale lip of plaster round each.
- **Wood:** long wavy grain, darker and lighter bands, knots with rings, nail heads top, middle and bottom, worn and split ends, and the odd bleached or dark board.
- **Roof tiles:** 10 by 9 texel tiles, lit upper edge, scalloped shaded lower edge, tones from dark with age to pale, mossy tiles, chipped corners, and a rare slipped tile.
- The castle now uses the **roof** surface for its roofs (before, its roofs had no texture) and a new **daub** surface for plaster walls; both are under the weathering shader.

**Checked:** the 726 tests, tsc and eslint pass; screenshots of the cottage, the gate walls and the courtyard from the running game show real brick with shade variation and cracked, patched plaster, and tiles on the cottage hood; the village square and the beach still render (the square is unchanged to the eye; its cobbles use a separate ground texture that was not touched).

**Not done:** the **trim sheet** (cornice, sill, lintel, plinth as their own texture) and the **ground textures** (paving, dirt, sand, grass) were not reworked; the village's cobbles and the courtyard's flagstones are as they were. The new textures were judged by eye in a still, not side by side with the reference images by you. The light is still a blue wash at night with few pools of warm light, and there is no blurred foreground frame yet. Frame cost was not re-measured on a real device (the maps are the same size on screen; the detail maps are four times the memory, 128 by 128 by 4 bytes each).

## 9. Gloomwhisk gets its own look (2026-12-02)

The texture pass above improved the shared pixel textures. Gloomwhisk now does not use them at all. `terrain.look: "realistic"` in a map switches the whole place to its own set (`render/gloom-textures.ts`), drawn in code the way a texture artist builds one: a height map for relief lit from the top left, then colour with large, medium and fine variation, stains, lichen, moss, chips and cracks. All are 256 texels, seamless and smoothly filtered (the village's are 128 and nearest-filtered, so they are chunky).
- **Ground (lit colour):** forest floor (dark moss and grass in several greens with a light scatter of fallen leaves), gravel track (pebbles of every size pressed into packed earth), old wet cobbles (domed stones with moss between), flagstones (bevelled slabs of cool grey-violet stone, damp ones darker, moss in the joints, hairline cracks), packed earth, garden loam, cliff strata.
- **Buildings (detail multipliers):** ashlar (cut blocks with bevels, recessed mortar, stains running down, lichen, chipped corners), slate roof (long staggered slates, each with a shadow under its lower edge, blue-black to grey-violet, a few mossy), smooth lime plaster (mottled, with water streaks and cracks), old oak (flowing grain, knots, silvery weathering). These also reach the stock houses of the village, because the whole place shares the set.
- **A smooth climb:** the two flights up the hill are now slopes (treads of the finest size, a rise of 0.03 each) and their tiny risers are drawn in the ground's own colour (`terrain-mesh.ts` `slopes`), so there are no stripes; the cat walks them without steps. Terrace walls are built stone (ashlar) instead of the old rock.
- **Checked:** 726 tests; screenshots of the forest road, village, cottage, ramp, gate and courtyard from the running game. **Seen:** the ground now reads as moss, leaves, gravel and wet stone with real relief; the flagstones and cobbles have lit edges and moss; the castle walls are cut stone with a shaded foot.
- **Not done / honest limits:** these are procedural textures, not photographs or hand-painted art; they are the best this code can do and are still a step below the reference images' density. Night is very blue and dark (the "moonlit" mood). Ground edges (where grass meets a path) still use the old chunky pixel edge pattern in the shader. The cat is still the pixel sprite. The textures were not measured for memory or speed on a real device (each ground texture is 256 x 256 x 4 bytes, about 256 KB; eight of them).
