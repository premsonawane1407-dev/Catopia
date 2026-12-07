# The Forgotten Kingdom: the castle in Pawsfield (rebuilt 2026-12-05)

History: Gloomwhisk Castle (2026-12-02) was discarded on 2026-12-04 and replaced by a first Forgotten Kingdom, whose throne hall was its own region reached through the great
door and a fade. This is the second version, and the one that stands: **the inside is part of the same world.** The cat walks from the forecourt through the great doors into the
hall, round the side chambers, up the dais steps to the throne, with nothing to press, no fade and no teleport, and the camera becomes a third-person one behind it while it
is inside. The `throne-hall` region and map are gone; the pause menu's "Go to > The throne hall" (the one teleport kept on purpose) lands in Pawsfield just inside the doors.

References: the concept sheet of the interior map the owner pasted (entrance, grand hall, side chambers, stained-glass galleries, throne staircase, throne room with the
sleeping white cat), `references/castle/`, and `references/map1/ref images/` (the throne hall, the knights, the kitten on the throne).

**The Devil May Cry 5 folder was used as a style reference only.** The brief said to take the reference of DMC 5; the game's folder was attached to the session and only its
directory listing was ever read. Nothing was opened, extracted or copied out of the game's files: no model, texture, sound or other asset from it is in Catopia, so there is no
source, author or licence to record. What was taken is a mood (gothic black iron, deep red, hard gold, moonlit stone, a very large dark room lit by few bright things), and every
piece of it is drawn by hand in code.

## The plan

Measurements in the hall's own frame (x across, z along, the great doors at +z, the throne at -z, y up from the floor at 1.0 in the world), in `features/game/world/kingdom/plan.ts`.
The frame stands in Pawsfield at `HALL_ORIGIN` (79.4, -47.3), the middle of the hall's length; every room, wall and prop is laid out in it and moved into the world once.

| Part | Size and contents |
| --- | --- |
| **Outside** | A forecourt, a stair between parapets up to a landing, a keep front with a pointed great doorway and a steep gable, two round flanking towers with slate spires, ruined curtain walls and corner towers (8 towers in all), 4 cat statues, 4 torch stands, 2 sconces and 2 braziers, 8 stained slits, slate roofs with four chimneys, moss, roots and ivy, in dense jungle. `gate-geometry.ts`, `layout.ts: gateLayout` |
| **The hall (the nave)** | 16 wide, 32 long, 11.2 high; ten clustered piers, a ribbed vault, blind arcades; two bays of tall lancets on each side (12 stained-glass lancets), the great triple window behind the throne; balustrades with stone cats between the piers in the two window bays (the "galleries", windows seen over a rail); a polished marble floor; a crimson carpet that follows every dais step; 10 cloths (8 banners, 2 curtains); 2 chandeliers; 14 candle stands, 8 sconces, 2 braziers; two rusted knights flanking the doors; urns, a lectern, portraits |
| **The dais and the throne** | Steps up 1.2 to a platform that runs to the north wall; a black iron throne (crescent horns, spire, serrated wings, a skull crest, scrolled arms, a deep red cushion) and the sleeping white kitten in a pink bow on it, who wakes when she is whispered to |
| **Library** (west, doors' end) | 8 tall and 2 low shelves of books, a reading table with two chairs, a stool, a lectern, a globe, a ladder, a rug, a stack of books; two windows; 2 candle stands, 3 sconces, 2 tapers |
| **Relic gallery** (east, doors' end) | Five relics (crown, scepter, idol, collar, orb), each in a brass-framed glass case on its own plinth with a small lamp of its own; two suits of armour turned to face the room; a round table with a map; two windows; 4 candle stands, 3 sconces, a taper |
| **Storeroom** (west, throne's end) | Barrels, casks, crates, sacks, a shelf of jars, hay, a chair; a tapestry over the passage to the vault; two windows |
| **Chapel** (east, throne's end) | An altar with tall candles, six pews in three rows, a rug; three windows, the one over the altar lit from behind |
| **Hidden vault** (behind the storeroom's tapestry) | A pedestal with a small treasure chest (the royal collar, which the cat can take), two chests, jars, a barrel; candles, sconces, a taper |

Counts are read from the loaded map (`kingdom-facts` check, 2026-12-05): hall 13 windows, 26 flame holders, 123 colliders; chambers 19, 9, 15, 8 and 5 props; 11 cloths in all
(8 banners, 2 curtains, 1 tapestry), 64 flame holders and 30 windows (21 of them throw light) in the whole castle.

### Walking in

- **No teleport.** The great doors are an opening in the front wall (3.4 wide, arched); the four chamber doors and the tapestry passage to the vault are gaps in the collision
  walls the same way. Every wall, pier, plinth, bench, barrel and candle stand is a collider from the same layout that draws it (`planColliders`, `chamber-layout.ts`,
  `layout.ts`), so what the cat sees is what it bumps into; `placeCollider` lifts a prop's height by the floor it stands on (a 0.9-high table on a floor at 1.0 would
  otherwise count as lying under the cat's feet and be walked through). `world-walk.test.ts` walks the real map from its start to the doors, up the dais to the throne,
  into every chamber and through the tapestry into the vault, and checks that the sealed places (inside the walls, behind the back wall, the throne itself) are not reachable.
- **Third-person view.** The map has a chase zone, `castle-inside` (`camera.chase` in `pawsfield.json`: x 57.8 to 101, z -71.1 to -30.5, a 4.2-unit blend at its edge, 54 degree
  lens, 7 degree pitch, the cat 15% of the window's height). Inside it the diorama's high, narrow camera gives way to a low, wide one standing behind the cat, so the long hall
  runs away in perspective. The distance behind the cat is worked out from the lens and the window so that one sprite pixel is a whole number of screen pixels (the cat stays
  crisp); the camera is held off any wall taller than itself and tips no more than 42 degrees against one. `player/chase-camera.ts`, pure and tested.
  The zone's west, east and north edges stand 4.2 units outside the castle's walls, where a cat never goes, so the blend is felt only at the great doors (the south edge, 1.2 units
  in front of them): a fifth of the way at the threshold, half at 0.9 units inside, the whole view from 3 units inside, and everywhere else in the castle it is whole. (A first
  version put all four edges at the walls, and the far ends of the library, the vault and the throne hall stood at 73 to 85% of the view, a 47 to 50 degree lens, because the blend
  is measured from every edge; `pawsfield.test.ts` now fails if any spot the cat can stand on more than 3.1 units inside the doors is short of the whole view.)
- **The look changes as the cat walks in** (`viewState.interior`, blended by the zone's margin): the day's sky is replaced by a dim cool fill and the fog thins
  (`interiorLook`, `render/time-presets.ts`), the depth-of-field blur gives way, and the sun or moon keeps its direction and colour because its light still falls through the glass.
  The sun is held to 40 degrees at most over the windows (`INTERIOR_SUN_MAX_ELEVATION`): a sun high overhead would put its patches at the foot of the walls where nobody
  looks; at 40 degrees a window five metres up throws its picture about six metres, to the carpet's edge, as a low sun in a cathedral does.
- **Nothing hides the cat.** A wall, tower or pier between the camera and the cat, and a banner, curtain or the tapestry too, is thinned in a fine dither round it on the screen
  (`render/see-through.ts`; the cloth was added after a walk through the storeroom's tapestry to the vault, where the tapestry hid the cat at the pedestal).

## Light, the priority

| What | How |
| --- | --- |
| **Stained glass** (`glass.tsx`, `glass-texture.ts`) | Each window's picture is drawn once on a canvas (diamond quarries of coloured glass in lead came, a medallion for each pane: a cat's face in gold, a crown, a star, a rosette); lit from behind on the glass, and **laid again as coloured light on the floor and walls where the sun or the moon comes through**: the patches slide with the hours, come in on the side the sun is on, are warm gold at noon and cold blue at night, and are gone when the light is behind the wall or below the horizon (`uVis`, up to 48 windows, each patch's mesh switched off when it has no light). A faint tinted shaft fills the air under each window, with dust turning in it. Lightning makes it all flare |
| **Torches and the glass** | The flames light the stone, the floor, the cloth and the metal round them. They do **not** change the glass's own picture or the patches: the patches follow the sun and the moon (and lightning) only. |
| **Flame light on every surface** (`render/flame-lights.ts`) | A castle has dozens of flames and a real light for each would be far too many for a forward renderer. The **nearest 16 flames (Full; 8 at Light; none at Minimal)** light every pixel of the stone, iron, cloth, floor, carpet and the cat in the pixel shader, with the same physically based lighting three.js uses for its own lights (diffuse and the specular highlight of each material's roughness), no shadow. The set changes as the cat walks and each light fades in and out as it joins or leaves it, so nothing pops; each flame's light flickers with its flame and leans a little on the draught. Each of the relic cases has its own lamp in the same system. Two real point lights remain on the throne (a warm one in front, a deep red one behind the seat; Full has both, Light the front one) |
| **Polished marble** (`floor.tsx`, `marble-texture.ts`) | Slabs of dark marble in a chequer of two stones, veined and grouted; polished, so every flame's highlight shows on it. On top, a **real mirror image** of what is bright above (the windows, the flames, the chandeliers, the banners, the cat and the dark silhouettes of piers and walls) is drawn from a camera under the floor into a small render target holding only the things on layer 1, and added by a Fresnel weight: faint looking down, strong at the low, grazing angles of the third-person view; blurred by each part's roughness, and the grout does not reflect |
| **Shine on metal** (`shine.ts`) | The castle's metal (iron, bronze, brass, armour, the throne, the chandeliers) is lit by a small environment made in code, once, at load: a dark vaulted room, warm toward the floor, with tall coloured windows and a few bright flames, filtered into a cube (PMREM). Given only to metal, so stone and cloth are not brightened by it. Not made at Minimal |
| **Relief** (`render/surface-material.ts`) | The joints of the ashlar, the courses of the slates and the grain of the boards are tilted into the surface normal from the texture's own derivatives, so the flames' light catches the edge of every course; stone 1.6, roof 1.3, wood 1.1 |
| **Weathering** | Moss, rust and soot on stone, wood and slate (`render/weathering.ts`), patina on bronze |

## Simulation

- **Flames** (`flame-sim.ts`, `fire.tsx`): each flame is a damped spring that the draught leans over and the heat makes pulse (a candle's flame breathes about five times a second,
  a great brazier's about twice, in proportion to the root of its size). Embers, sparks and smoke are particles with real bodies: hot air lifts them (strongest while they are hot),
  the air slows them, swirling eddies turn them, the draught carries them; sparks are thrown out of the braziers, fall under gravity and bounce on the floor; smoke spreads as it
  climbs and thins to nothing. Fixed 1/60 steps from a seeded sequence, so it is the same at any frame rate and every time. Drawn as instanced billboards (a handful of draw calls
  for a whole place), HDR colours for the bloom, and a warm pool of light that breathes on the stone near each.
- **Cloth** (`cloth-sim.ts`, `cloth.tsx`): the banners, curtains and the tapestry are real cloth, a grid of points on stiff links (along the threads, across the diagonals, over every
  second point) integrated by Verlet's method and pulled straight by relaxing the links a few times a step. Gravity pulls it, the hall's draught pushes it (stronger where the cloth
  turns to face it, in gusts that swing it out and let it settle), a wall behind stops it, and **the cat pushes it aside as it brushes past**. The pleats are laid over that in the
  vertex shader and the normals follow both, so the folds catch the flames. A cloth that nothing draws (out of the view and out of the floor's mirror) is left as it hangs.
- **Chandeliers** (`chandelier.tsx`): a pendulum pushed by the same gust; its 18 candle flames swing with it.
- **The air** (`hall-atmosphere.tsx`): a slow draught that comes in gusts and settles, now and then lightning (two quick flashes, then a fall) with thunder a moment later
  (`catopia:thunder`, wired to the sound in `audio/world-sounds.ts`), dust motes turning in the moonlight, three low layers of cold mist. Restrained: gusts mostly mild, a strike every
  22 to 54 seconds.
- **The kitten** (`kitten.tsx`): breathes, blinks, a few z's drift up; whispered to, she stirs, yawns, stretches and sits up, paws together (a story flag, `world-fx.ts`).

## Quality tiers

| | Full | Light | Minimal |
| --- | --- | --- | --- |
| Render scale, post stack | 1.0, bloom, blur, MSAA 4 | 0.75, bloom, blur, SMAA | 0.6, none |
| Flames lighting every surface | nearest 16 | nearest 8 | none (the pools and billboards remain) |
| Floor mirror | full size | 0.6 | none |
| Glass patches, shafts and dust | yes (dust 14 a window) | yes (7) | glass glows only |
| Hall dust and mist | 150 motes, 3 mist layers | 70 motes, 1 layer | none |
| Flame detail (embers, smoke) | 1 | 0.6 | 0.25 |
| Cloth resolution | 1 | 0.7 | 0.5 |
| Throne's real lights | 2 | 1 | 0 |
| Metal environment | yes | yes | no |

The automatic quality governor (Full, Light, Minimal) is unchanged and steps down after two 90-frame windows over 22 ms. Reduced motion stops the flames' and cloth's ambient motion
and the hall's air; walking the cat still moves what it touches.

## Assets and licences

**No imported assets.** Every geometry (about 0.52 million triangles for the whole castle, outside 184k, hall 190k, chambers 143k, built in code at load), every texture
(stone and wood reuse the project's surface textures; the marble, carpet, banners, curtains, tapestry, stained glass and the kitten are drawn on canvases at load) and every shader is
made in code, so there is no source, author, attribution or file size to register: nothing was added to `docs/ASSET_CATALOG.md` or `docs/ASSET_LICENSES.md`. Nothing was downloaded.

## Decisions

- **The castle is part of Pawsfield, not a region.** The walked way between places is for places you enter as another room (the shop, the cave); the castle is a building in the world,
  and the owner asked that the cat walk in. Its inside lives in its own frame (x across the hall) so the plan is simple numbers, placed in the world once.
- **Flame light is injected into the materials, not made of real lights.** A forward renderer works out every light for every pixel of everything; the castle has 64 flame holders.
  Taking the nearest 16 into the surface shaders gives all of them light that falls on bricks and polished stone (and that specular highlight) at the cost of one loop, where a
  real light each would have meant 64 passes through every pixel. Measured as costing nothing visible in frame time (interleaved A/B at the hall's middle: within the run-to-run spread).
- **Sun capped at 40 degrees inside** so the patches fall where they can be seen.
- **Per-case lamps** in the relic gallery, so the five relics are lit by something that reads as their own lamp (the plain flame lights were too far and too dim to show them).
- **The castle's meshes are drawn in 32-unit chunks**, like the world's other merged meshes. Drawing each material as one mesh was tried and measured and rejected (see below).
- **`chase` camera zones are map data**, like `camera.zones`, so any later interior can have one without code.

## Checks (2026-12-05)

Run on one PC (Windows 11, an integrated AMD Radeon GPU) in headless Chrome driven by Playwright at 1280 x 720, with the game's own debug hooks (`window.__catopia`). Nothing was tried on any other device.

**Checked by command**, after the last source change: `npx tsc --noEmit` exit 0, no output; `npx eslint . --max-warnings=0` exit 0, no output; `npx vitest run` 70 files, 835 tests passed; `npm run build` exit 0 (`/`, `/play` and `/lab/look-test` static, `/community-preview` dynamic). The castle's own tests: `plan.test.ts`, `kingdom.test.ts`, `gate-geometry.test.ts`, `flame-sim.test.ts`, `cloth-sim.test.ts` (with the draw gate), `glass-bake.test.ts` (the faster bake against a copy of the old one, byte for byte, at four window sizes), `player/chase-camera.test.ts`, `render/see-through.test.ts`, `world/map/world-walk.test.ts` (the real map walked from the start to the doors, up the dais, into every chamber and through the tapestry; the sealed places are not reachable) and, in `world/map/pawsfield.test.ts`, the third-person view: no spot the cat can stand on more than 3.1 units inside the doors is short of the whole view, and through the middle of the doors the blend only grows and never steps by more than 5% between two spots a tenth of a unit apart.

**Checked in the running game:**

- **Walked in with real key presses, no teleport.** A Playwright script (not kept in the repository) plans a route over the game's own collision data and holds the arrow keys (Shift to run, E to interact) to follow it; the only thing steering is which keys are down, decided from the cat's reported position. From the world's start in the village (77.8, -2.3) it walked to the forecourt, the great doors, the knights, the relic gallery, Biscuit in the library, the library, the throne, the kitten, the chapel, the storeroom, the hidden vault and the royal collar: 12 stops, about three minutes. On the dev server and again on the production build, both pinned at Full by day, and a third time on the production build in the automatic quality mode (also by day): every stop reached to within 0.32 units; every stop's prompt showing; E gave the right words each time (the script logs each caption); the kitten woke and the collar was taken ("Found: Royal collar and 25 coins"; `catopia.progress.v1` held 25 coins, the royal collar and the kitten's flag); no stuck cat; no console or page errors. Between two samples of the cat's position (1,806 on the dev server, 1,795 on the production build, 1,746 in the automatic-mode walk) the largest step was 0.23, 0.26 and 0.28 units; a teleport would be many units. A few pairs of samples about 0.06 s apart implied 3.3 to 3.4 units a second against a run of 1.64: the page's frames and the script's reads are not in step, no step was larger than 0.28. The lens (read on the dev server only): 28 degrees at the forecourt and the doors, going to 54 through the doors, and 54 at every stop inside. Frame time while walking varied by up to 2 times between the runs.
- **What the walk found, and what was done.** (1) The far ends of the library, the vault and the throne hall stood at 73 to 85% of the third-person view (a 47 to 50.5 degree lens): the zone's edges were at the walls and the blend is measured from every edge. The west, east and north edges now stand a margin outside the walls, and the lens reads 54 at all three. (2) The tapestry over the vault passage hid the cat at the pedestal: cloth is now thinned round the cat like the walls. (3) A strong orange haze lay over the whole picture at the pedestal. The same spot photographed again after the first two changes is clear, and the cat is in view; the haze's cause was not isolated (it was seen while the view was 85% blended and was gone when it was whole).
- **The light changes with the sky.** The hall (79.4, -44.5) and the library (65.4, -39.3) were photographed at the game's five moments (dawn, day, golden, dusk, night) on the production build at Full; eight of the ten pictures were looked at (the hall at all five, the library at day, dusk and night). The coloured patches of the windows lie in different places and colours in each: in the hall a warm gold, orange and green one across the floor by day, a big orange one across the carpet at golden hour, a green one and a band of red and blue by the dais at dawn, one lying across the carpet by the cat at dusk, and cold teal and blue ones on the carpet by night; in the library a blue one by day and a blue-violet one at dusk, and none at night (as the code has it: a window the light is not entering throws none).
- **Enter and leave.** Three cycles with the real controls on the production build at Full (Escape, "Leave the street", the controller button in the community's top bar, Begin): one graphics context live after every entry, none after every leave, none lost (4 created, 3 released, the fourth live); the scene's counts steady (164 geometries on the first entry and 167 on the three after it, 78 textures and 69 programs every time); no console errors.
- **Frame cost.** Production build, one page open, the cat placed at each place and left for 5 s, two rounds. "Frame" is the game's own bench (60 frames one at a time with the GPU waited for): the median of the rounds' p50 with the two rounds in brackets. "Live" is the overlay's average over the last 90 frames and its p95. The library, storeroom, chapel and vault were measured in a second run at Full only.

  | Place | Full: frame ms [rounds] | Full: live avg (p95) ms | Full: calls, triangles | Light: frame ms | Minimal: frame ms |
  | --- | --- | --- | --- | --- | --- |
  | Forecourt | 22.3 [21.0, 22.3] | 16.7 (19.1) | 235, 1.51 M | 16.8 | 6.1 |
  | Hall's middle | 38.8 [38.8, 36.3] | 29.3 (33.4) | 343, 2.99 M | 24.5 | 8.2 |
  | Throne | 34.6 [28.0, 34.6] | 16.8 (17.8) | 260, 2.26 M | 21.6 | 7.8 |
  | Relic gallery | 45.4 [26.8, 45.4] | 19.6 (22.0) | 284, 2.94 M | 21.9 | 9.8 |
  | Library | 44.1 [42.0, 44.1] | 37.9 (64.5) | 338, 3.01 M | | |
  | Storeroom | 29.5 [27.7, 29.5] | 22.2 (26.4) | 235, 2.30 M | | |
  | Chapel | 26.8 [26.8, 25.9] | 16.7 (18.0) | 246, 2.36 M | | |
  | Vault | 31.6 [31.6, 22.6] | 19.9 (24.2) | 219, 2.23 M | | |

  The two rounds at one place differed by up to 19 ms (the relic gallery) and this PC's speed drifts by tens of per cent from run to run, so these are ranges, not points: Full costs about 22 to 45 ms a frame, Light 14 to 25 and Minimal 6 to 10 (the live average at Minimal is 6.1 ms, 165 frames a second, except 12.4 at the relic gallery). At Light the live average was 22 ms (p95 31) at all four places. The governor steps Full down when two windows of 90 frames average over 22 ms.
- **The governor in the automatic mode.** The third walk left the quality setting on its default, automatic, and the page began at Full: the live frame average read 16.7 ms at the forecourt, 21.0 at the great doors and 32.9 at the knights (375 calls, 3.3 million triangles, still Full), and at the relic gallery the tier read Light, so the governor stepped down once, somewhere between the knights and the relic gallery (only the tier at each stop was recorded, not the moment). It stayed at Light to the collar and never went on to Minimal. The live averages at the nine later stops, in walking order, were 19.9, 19.8, 22.5, 22.4, 22.5, 19.7, 21.6, 32.1 (the vault's door) and 25.1 ms, their p95 17.6 to 28.2 ms, 31 to 51 frames a second. So on this PC someone who leaves the setting alone plays the castle at Light, at about 20 to 25 ms a frame, with a slow stretch at the vault. Why the governor did not step down again when several stops read a little over its 22 ms line was not looked into; whether a better GPU stays at Full, and how this one behaves over a longer stay than a three-minute walk, was not tried. The looks of Light: four of that walk's pictures were looked at afterwards (see "Pictures looked at").
- **What the trees cost.** The world's trees are 22 chunks of geometry, 1.57 million triangles, in woods the walls hide from inside. With those chunks switched off in a test page (nothing changed in the game), the triangles drawn in a frame at the hall's middle fell from 2.99 to 1.07 million (the shadow pass and the mirror draw them again) and a frame at Full on the dev server from 43.4 to 33.1 ms; in the library from 30.3 to 25.1 ms (3.01 to 1.12 million triangles); in the relic gallery from 22.4 to 21.1 ms (2.94 to 0.99 million). Three interleaved rounds each; the rounds differed by up to 21 ms. So the woods are about a quarter of a frame at most; what the rest is was not taken apart (the post stack, the mirror and the flames' light are the likely cost, none measured by itself). Not done in the game: the camera stands outside the front wall while the cat is within about six units of the doors, so hiding the woods needs care.
- **Load time.** From the page request to a game that can be played, on the production build (the script presses Begin): Full 16.5 s, Light 14.4 s, Minimal 12.0 s, one load each; the first visit of the enter and leave check took about 16 s, and entering again from the community 9 to 10 s. Earlier the same day, measured on the production build around two changes (the shaders compiled together, `PreLink`, and the glass baked faster): the joined world with the castle went from 22.9 to 24.1 s to 16.5 to 16.7 s, and the village map on its own from 9.5 to 7.9 s.
- **Pictures looked at.** A screenshot was taken at every stop of each walk (the third walk's took the first two's file names, so only the third walk's pictures still exist); the ones looked at from the first two walks were the great doors, the hall from its doors, the relic gallery, the library (before and after the fixes), the throne (dev server and production build), the chapel, the storeroom, the vault and the collar (before and after the fixes), and the eight time-of-day pictures above. From the third walk (at Light, a 960 x 540 buffer) four were looked at: the throne, the relic gallery, the library and the vault at the collar. They show the glass's colours (with its patches of light on the floor at the throne and in the library), the flames (and, at the throne, their reflections on the polished floor), the kitten and Biscuit where they should be, and the cat in view in every one; the vault shows no haze; and the nearest walls and piers carry the see-through stipple (a known row). In the library the light shafts read as hard-edged wedges from the steep camera, a judgment from one still picture that was not acted on.

**Not checked:**

- A phone, a narrow window, touch, a gamepad, Safari, Firefox, a weaker GPU or another PC.
- Sound: the thunder, and the world's wind and gulls inside the castle. Nothing was listened to.
- Minimal inside the castle by eye (it was measured only), and Light beyond four still pictures (it was also walked through once in the automatic mode).
- The castle watched in motion by a person. Every judgment of look and feel is from still pictures and numbers; the flames, the cloth and the dust are simulated and were not watched.
- The key-press walks at dusk, dawn or night (all three were by day; the other moments were photographed at two places), and the way back out of the castle by key (the world is one map, so out is south, but it was not walked).
- The shop, lighthouse and cave doors by key presses, and the road to the beach by key presses (checked earlier with the game's own step).
- Two windows open at once (that roughly doubles every number above).
