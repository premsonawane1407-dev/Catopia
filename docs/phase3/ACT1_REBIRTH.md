# Act I: Rebirth — build record

Status: **in progress.** Direction change (decided with the user): characters are **hand-built 2D pixel sprites**, not 3D models; attacks and effects will be pixel-styled too. The game is unchanged for players; everything below lives under `features/game/encounter/` and the dev-only lab routes
`/lab/encounter` (clip viewer) and `/lab/encounter/arena` (playable combat). Nothing in the real game imports them yet.

## Stage record: combat core and the Knight (this pass)

What exists:

- **Characters in code** (`characters/`): rig, pose/clip/blender, the Forgotten Knight model, cloak/scarf cloth, sword.
- **Sword-path animation** (`arm-ik.ts`, `sword-path.ts`, `move-clip.ts`): a slash is designed as the blade's path; a two-bone arm solve, with the elbow
  swivel chosen over the whole move (Viterbi), is baked into ordinary pose keys. Hit segments are read back from the finished clip, so what hurts is what is drawn.
  A bug found and fixed on the way: the swivel reference is now chosen per move (`chooseReference`); a fixed reference is singular when the arm points along or
  against it and made the whole arm flip 80–125° in one frame.
- **Combat simulation** (`combat/`): fixed 60 Hz, deterministic; run, jump, double jump, coyote and jump buffer, dash with i-frames, air dash, input buffer, cancels,
  motion with gap-closing, hit-stop, hit resolution (swept blade vs body capsule, one hit per target per swing), training dummy, arena.
- **Moves**: light1 → light2 → light3 chain (frame data and clip single-sourced). **States**: jump, fall, land, dash, hurt.
- **Animator** (`knight-animator.ts`): sim → blender; move clips driven by the sim's frame count; stride-matched locomotion; hit-stop freezes the pose.

### Checked by command
`npx tsc --noEmit` clean; `npx eslint . --max-warnings=0` clean; `npx vitest run` 78 files / 980 tests passed (123+ of them in `features/game/encounter`, including
frame-data/clip agreement, no arm snap > 60° a frame, determinism, a 6000-frame random-input fuzz with no NaN, a 960-frame busy fight with no joint turning > 75° a frame).
`npm run build` was **not** run this pass.

### Checked in the running game (headless Chrome, real key events, `/lab/encounter/arena`)
Run: idle → walk → run → walk → idle. J, J, J chains light1 → light2 → light3 and lands three hits (dummy 400 → 392 → 383 → 369). Space then Space gives a jump
and a double jump (peak ≈ 1.55). Shift dashes. Frame time p50 16.7 ms, p95 18.5 ms (vsync-bound, one 150 ms first-use hitch), no console errors.
Filmstrips of light1–3 viewed.

### Not checked / not built yet
No heavy, air attacks, plunge, launcher, weapon throw/recall or ice magic. No foot-lock IK, tail/ear springs or left-hand IK. No hit VFX, trails, scaled shake beyond
a simple camera kick, or audio. The Fallen Sovereign, boss AI and phases, and every story stage (awakening → transformation → death → title → revival → warrior →
collapse → void → boss fight → return → throne) are not built. The in-app browser pane throttles animation frames, so verification used headless Chrome. Not
watched by a person; feel/balance untested; no real gamepad/touch; only this PC's GPU.

## Stage record: the pixel-sprite Knight

Why: it saves the modelling and rigging time of 3D characters and matches the concept sheet. The combat simulation, frame data, hit resolution and animator are
renderer-independent and were kept; only the presentation changed. The 3D Knight stays reachable at `?mode=3d` as a reference.

What exists (`features/game/encounter/sprite/`):
- `raster.ts`: a software pixel painter (no anti-aliasing, per-part dark outline, light and shade edges); pure TypeScript, deterministic, testable in node.
- `knight-rig.ts` / `knight-draw.ts`: a flat side-on skeleton (the same `Rig`/clip/blender classes as before) and the painted Knight: dark cat, icy eye, steel armour with
  bronze trim, crimson scarf and tattered cloak, runed glowing greatsword. 224x208 px canvas, 60 px per world unit.
- `sprite-clip.ts`: sword path -> two-bone arm solve -> baked 60 Hz keys; the blade's hit segment is read back from the finished clip. The elbow takes whichever of its
  two solutions is nearest the previous frame's (two fixed rules were tried first and both flipped on the windup path; found by measuring per-frame turn).
- `knight-sprite-clips.ts`: idle, walk, run, jump, fall, land, dash, hurt, light1-3 (frame data shared with the 3D Knight's move table).
- `secondary.ts`: damped-spring cloak, tail and scarf pushed by his motion. `knight-sprite.ts`: ties it together; `buildSpriteMoves()` gives the simulation its move
  definitions with hit volumes from the sprite's blade.
- The arena (`/lab/encounter/arena`) draws the sprite by default on a billboard (nearest filtering, flips to face left or right, side-on camera).

Checked by command: `tsc --noEmit` clean; `eslint . --max-warnings=0` clean; `vitest run` 80 files / 1024 tests passed (46 for the sprite stack: painter, clip reach,
no arm snap, loops close, no frame-edge clipping across every frame of every clip, boots on the floor, small flat palette, cloth springs, a fight and a 600-frame busy
painted run). `npm run build` not run.

Checked in the running game (headless Chrome, real key events): run, J-J-J chain (three hits, 400 -> 369), jump + double jump (peak 1.59), dash, all with the sprite;
frame time p50 16.7 ms, p95 18.2 ms; no console errors. Screenshots of the chain, dash and jump viewed. The camera distance was changed afterwards and not re-run.

Not checked / known: the cloak looks blobby when it streams horizontally in a dash; the training dummy is still a 3D prop; no heavy/air/plunge/throw/ice moves, no
hit effects or trails yet, no audio; the Fallen Sovereign sprite, boss AI and the story stages are not built. Not watched by a person; feel untested; this PC only.

## Stage record: the Fallen Sovereign and the boss fight

Built from the user's concept sheet and the pixel reference image: a tall slender black cat in a spiked crown, high spiked collar, gown and bodice set with magenta gems and
rose-gold trim, a crimson-violet tattered cloak, a curled tail, a crystal-headed staff, and a crimson orb floating in her far hand.

What exists:
- `sprite/painter-base.ts` (shared painter helpers, extracted from the Knight's painter), `sovereign-rig.ts`, `sovereign-draw.ts` (352x336 canvas), `sovereign-clips.ts`
  (idle, walk, sweep1, sweep2, slam, orb, blinkOut, blinkStrike, nova, stagger, phase roar, death; staff arm solved by the same 2D solver as the Knight's sword, now
  parametrised by bone lengths and weapon segment), `sovereign-sprite.ts` (animator, spring cloak/tail/gown, `buildSovereignMoves`).
- `combat/sovereign-data.ts` (frame data: every attack has a telegraph of at least 10 frames in which nothing can hurt), `sovereign-sim.ts` (deterministic seeded state
  machine: idle/attack/stagger/phase/dead; weighted choice by distance band, never the same attack twice running; poise and stagger; 480 HP, phases at 2/3 and 1/3 that one
  blow cannot skip, with a roar in which she is invulnerable), `hazards.ts` (orb, crystal spikes with a floor warning, expanding nova ring; one hit each; dashable or
  jumpable as appropriate).
- Phases: 1 = sweep, sweep combo, slam (a line of crystals toward where he stood), one orb; 2 = adds the blink strike (vanish, reappear behind him), fans of 3 crystal lines,
  2 orbs, shorter pauses; 3 = adds the nova ring (jump it), 3 orbs, 8-crystal lines, faster. `combat/hits.ts` now judges any attacker's swept weapon against any target, so her
  staff is tested by the same code as his sword.
- Arena (`/lab/encounter/arena`, sprite mode, boss on by default; `?boss=0` for the dummy): her billboard (fades when she blinks), hazard visuals (simple flat-colour
  placeholders that show where and when things hurt), a boss health bar with phase notches, telegraph marker, defeat/victory banners, R to restart.

Checked by command: `tsc --noEmit` clean; `eslint . --max-warnings=0` clean; `vitest run` 82 files / 1066 tests passed. New: 21 sim tests (determinism by seed; nothing hurts
before a telegraph ends, across 3 seeds x 6000 frames; no immediate repeats; attacks chosen only inside their distance bands; phase-gated attack sets; later phases act more
often; thresholds cannot be skipped by one blow; roar invulnerability; poise stagger and the damage bonus during it; the Knight's sword hurts her; each hazard's behaviour
including dodging; blink ends behind him and she cannot be hurt while gone; two 5-minute scripted fights with no NaN, breakout or health gain) and 21 sprite tests (reach, no
arm snap, loops close, the slam's staff tip is at the floor on impact and no clip drives it through the floor, no frame-edge clipping in any clip, stands on the floor and is
taller than the Knight, flat small palette, painted every frame of a 5400-frame fight through every state). `npm run build` not run.

Found and fixed on the way: her slam's staff was still in the air at the moment of impact and then pierced the floor; her gown's trailing drape hung below the floor; the
canvas clipped her at the bottom and right.

Checked in the running game (headless Chrome, real key events, `/lab/encounter/arena`): a bot fought her for 70 s and took her through phases 1, 2 and 3 to death (two
phase pushes were done with a test hook, `damageBoss`, to reach the later phases within the time), seeing orb, sweep, combo, slam (floor glyphs then crystals), nova,
stagger and the phase roars, 44 hits landed, the Knight's lowest health 24 of 100, no deaths; frame time p50 16.7 ms, p95 19.3 ms; no console errors. Screenshots of the
telegraphs viewed.

Not checked / known: the blink strike was not seen in the browser run (covered by sim tests only); fight difficulty and feel are untested by a person (a bot only proves it is
completable, not that it is fair or fun); the hazard visuals are placeholders, with no hit sparks, trails, screen shake beyond a simple camera kick, or any audio; the Knight's
cloak looks blobby when it streams flat in a dash; heavy/air/plunge/throw/ice moves for the Knight are still not built; the story stages (awakening, transformation, death,
title, rebirth, dialogue, collapse, void, return, throne) are not built and nothing here is connected to the real game yet.

## Stage record: the characters become the user's paintings, with dark energy and effects

Direction (from the user): the fighters must look exactly like the two concept paintings, wrapped in dark energy, with detailed sword movement, power effects and attacks.

What exists:
- **Art pipeline** (`scripts/art/`, CommonJS developer tools, not linted or shipped): `pixelate.cjs` turns a painting into clean pixel art (4x downsample, hard alpha, 56-colour palette);
  `slice.cjs` + `slice-knight.cjs` / `slice-sovereign.cjs` cut it into layered parts (front-to-back by z; the area each part hides is filled so a part can move without a hole;
  cloaks are filled with a dark crimson), pack an atlas (`public/game/encounter/art/*.png`) and write a manifest of parts and joints
  (`features/game/encounter/sprite/art/*.json`). A check mode rebuilds the painting from the parts: it matches the source in 0 (Sovereign) and 9 (Knight, isolated specks) pixels.
- **Cut-out rig** (`sprite/art.ts`, `art-view.ts`): the manifest becomes the same `Rig` the clips, blender, animator and simulation already use (joint offsets are the painting's own),
  each part is a textured quad on its joint, and each cloak is a strip whose rows stay level and shear with the cloak's spring chain.
- **Painted Knight** (`knight-art.ts`): the clips are retargeted to his proportions (shoulder farther back, shorter arms: grip keys scaled and shifted) and his sword is the painted one
  (hit segment from the painted blade). At rest he is the painting.
- **Painted Sovereign** (`sovereign-art.ts`): the painting has no weapon, so in a strike a blade of crimson energy extends from the clawed hand along the same weapon joint her hit volumes
  use; the orb in her raised hand pulses, brightens before a cast, and leaves her hand when thrown. Her body is one column (she glides), so a crouch lowers it only a little.
- **Arm baker** now reads bone lengths and rest directions from the rig (so a painted, not-quite-vertical arm solves correctly) and takes `gripShift`/`gripScale`; clips take a profile.
- **Effects** (`app/lab/encounter/arena/`): `aura.ts` (GPU shader: dark flame wisps snapped to a pixel grid and posterised to a bright rim, a dark glow and a near-black core, with
  sparks; stronger when she gathers power or roars, bluer for him, pink for her); `trail.ts` (crescent that follows the blade's last 0.17 s in four flat bands, white-hot to dark);
  `fx.ts` (pixel starbursts, shards and floor rings on hits, heavy blows, hard landings, the slam and the nova).
- Arena modes: default is the painted pair; `?mode=sprite` is the procedural pixel pair, `?mode=3d` the 3D Knight; `?boss=0` the dummy.

Checked by command: `tsc --noEmit` clean; `eslint . --max-warnings=0` clean; `vitest run` 84 files / 1103 tests passed. New tests: manifests consistent with their atlases; every rigid part
exactly where the painting has it (rest pose, sword turned to its painted angle); cloak strips are the painted rectangles; idle hand and sword where the painting has them; boots on the
floor; clip reach and no-snap limits on the painted skeletons; the weapon segments' length and the slam's tip at the floor; the energy blade picture. `npm run build` not run.

Checked in the running game (headless Chrome, real keys): the painted Knight in idle and through light1 in slow motion (windup, cut, hit burst, recovery) with aura and trail running;
a bot fought the painted Sovereign through all three phases to her death twice (38 and 35 hits, Knight's lowest health 34-48, no deaths), frame time p50 16.7 ms, p95 17.8 ms, no
console errors. Found and fixed from those looks: leftover blade pixels in the leg parts (a ghost sword), a pale cloak fill, cloaks turning into planks in a dash, and an aura drawn
in the opaque pass that the floor painted over.

Not checked / known: the painted Knight's walk, run, jump, dash and hurt were checked by the baked-clip tests, not watched; the cut-out has the limits of the technique (parts turn
rigidly in the plane, and the hips area behind the sword shows faint banding where the sword used to hide it); the Sovereign's blink strike and nova were not looked at in the browser
this pass; her energy blade and the crimson trail were seen only in passing; hazard visuals (orb, crystal glyphs, ring) are still flat-colour placeholders; no audio; the effects
modules have no unit tests (they are visual); the paintings' rights are unverified (see the licence register). Not watched by a person; feel untested; this PC only.

## Stage record: effects polish

What changed (`app/lab/encounter/arena/`, plus one sim hook):
- **Hazards in pixel art** (`hazards-view.ts`): the orb is the orb cut from her painting (with two ghosts trailing it); each crystal spike is a ritual-circle floor glyph that brightens and
  turns, then a cluster of violet crystals that rises past its height in three frames, settles, holds and sinks, throwing a burst as it breaks through; the nova is a jagged three-tone
  ring whose edge is spiked. All textures are drawn once with the pixel painter.
- **Telegraphs**: a hatched wedge on the floor shows where one of her melee strikes will land, brightening through the telegraph and flashing in its last frames; motes of light are
  drawn in toward her as she gathers an orb or a nova (one per two simulation frames, so the count follows the fight's time, not the screen's).
- **Knight**: a puff and a ring at his feet on a dash, a ring on a jump (larger on the double jump), a ring on a hard landing. **Phase change**: the screen flares pink, the camera slams,
  a great ring runs out from her. **Stagger**: a heavy burst at her head.
- **Tuning from looking**: gathering motes were white confetti (now small, in the power's colour); her aura's core hid her dark figure (lighter core, smaller); her energy blade was a
  thin line (1.8x thicker).
- `SovereignSim.force(attackId)` and the arena hooks `forceBoss`, `bossPhase`, `speed` let a single attack be started and filmed in slow motion (tested).

Checked by command: `tsc` clean, `eslint . --max-warnings=0` clean, `vitest run` 84 files / 1105 tests passed (adds the force hook: starts the named attack, runs its moves in order, returns to
waiting; refuses an unknown one). `npm run build` not run.

Looked at in the running game (slow-motion films with real key events / forced attacks): the slam with its glyph fans and erupting crystals; the orb cast, flight and hit; the blink strike
(she fades, the wedge appears behind him, she reappears and thrusts, burst on the hit); the nova ring racing out and catching him; the Knight's dash and double jump. The cloak now shears as a curtain
in a dash.

Not checked / known: the effect modules (aura, trail, fx, hazards view) have no unit tests (they are visual and need a browser); the orb and crystals use flat additive/normal blending without
a dedicated glow pass; no audio; the cut-out limits remain (legs and arms turn rigidly in the plane). Not watched by a person; feel untested; this PC only.

## Stage record: the story stages (this pass)

Every state of the encounter now plays, in order, in a dev-only lab page: `/lab/encounter/act1`. It is not in the real game yet (nothing outside `app/lab` and `features/game/encounter` imports it).

What exists:
- **The director** (`features/game/encounter/story/`, pure TypeScript, tested): `director.ts` gives each of the 16 controller states its cinematic as a timeline of values written to the live bus and to a story state
  (`state.ts`), plus named cues, and gives the moments that need the player (using the throne, pressing on through the dialogue, the fight, sitting down) their interaction. Every cinematic ends by asking the
  controller to move on *from its own state*, so a second ask is refused. `dialogue.ts` (replaceable placeholder lines, a typewriter runner: the first press finishes a line, the second moves on), `shots.ts` (a keyed
  camera shot for every cinematic state; the last shot of a state meets the first of the next), `layout.ts` (where the hall's things are, shared with the fight, and `daisHeight` for the three steps), and a
  `jump(state)` test hook that starts the act anywhere with what the states before it would have left behind.
- **Act I as the user described it**: the cat walks the hall and uses the throne; the throne wakes (the hall darkens, the torches sink and turn red, the runes burn, lightning, the kitten stirs, rises, walks down the steps with
  glowing red eyes); the kitten bursts and the Sovereign gathers out of pixels inside a shockwave; she casts the real orb at the cat, which is struck and falls; black; the title "ACT I : REBIRTH"; the cat revives in a
  pale blue light with lightning; it becomes the Knight (he gathers out of pixels, blade last); the dialogue; the castle is eaten away by a glowing front into the void; the fight; the Sovereign cracks, then comes apart
  pixel by pixel in slow motion and a flash; the void falls away and the castle builds itself back from the centre; the Knight walks to the dais, climbs, sits on the empty throne, stands, and the original cat is back.
- **Cat and kitten** (`sprite/pets.ts`, painted with the same pixel painter; tested for fit and flat colour) and `act1/pet-billboard.ts`.
- **The hall** (`act1/hall-set.ts`: a cutaway side-on hall with chequer marble, pillars, banners, a stepped dais, a crowned throne, a moonlit window, torches, lightning), the **dissolve** (`act1/dissolve.ts`: a shader patch
  chained onto the hall's materials, a noisy front with a glowing rim, forward to eat the world and reverse to rebuild it), and the **void** (`act1/void-set.ts`: sky, milky way, nebulae, galaxies, 2,200 twinkling stars,
  six invented constellations drawn as thin lines, shooting stars, endless dark water that reflects the same sky function through ripples thrown by the fighters, all posterised in a square-root space).
- **The fight is hosted, not rebuilt**: the arena scene takes an `ArenaStory` (`control()` each frame: whether the simulation runs, whether keys reach the Knight, whether it owns the camera, how much of each fighter is
  shown, where the Knight is walked and how seated; `poll`; `onBossDefeated`; `onPlayerDefeated`; `onFrame`). So the Knight and the Sovereign are the same actors from the awakening to the end, and the story's blast is the
  Sovereign's real orb attack, forced at the right moment. A lost fight restarts the phase she was in (a count, never a new state).
- **Overlay** (`act1/overlay.ts`, plain DOM updated imperatively): fade, flash, vignette that tightens with dread, shockwave ring, title card, dialogue box, prompt, banner.
- Both fighters can now be shown a pixel at a time (`arena/reveal.ts`), and the painted Knight can sit (`ArtKnight.setSit`: thighs forward, knees bent, hips lowered by the leg geometry).

Checked by command: `tsc --noEmit` clean; `eslint . --max-warnings=0` clean; `vitest run` 86 files / 1137 tests passed (the story suite is 27 tests: every state visited once in order and the act ends; mashing the use key through the
cinematics skips nothing; the throne cannot be used from far away or twice; the dialogue needs a press per line; a lost fight is a count, not a re-entry; the live values at the key moments; the world is exactly as it was at
the end; cues come in the story's order; a jump to *every* state, played on, reaches the end; shot continuity at every cut and no camera step over 0.4 a frame; the dais never falls or jumps); `npm run build` passed (exit 0, 61 s).
The lab routes are static (no runtime file reads), as `/lab/look-test` is.

Checked in the running game (headless Chrome, real key events, this PC's GPU): the whole act played start to finish with real key presses, all 16 states entered once in order (116 s of story before the final stand-up, the fight
about 20 s with a bot that fights for real and two test-hook phase pushes), no console errors; frame time p50 16.7 ms, p95 17.9 ms, one 1.1 s hitch at first use of the void's shaders; the opening (E from the door does nothing,
the prompt appears at the throne); the sit sequence with real keys (climb, sit, "Stand up", the cat is back); losing the fight twice (retries 1 then 2, state never re-entered, the Knight restarts, she restarts at hp 320 in
phase 2). Every state's screenshots were looked at. Defects found and fixed from looking: the camera sat inside the near pillars and wall (dialogue, collapse and throne shots were walls) so the hall is now a cutaway; the
void's colour quantising crushed dark tones into black blobs (now quantised in a square-root space); the water plane, centred on the camera and so sorted last, painted over the fighters' auras (now drawn right after the sky);
the arena's "SOVEREIGN IS DEFEATED" banner never went away; a jump skipped the cat's walk; the original cat did not come back after "Stand up".

Not checked / known: **no sound at all** (the cues are raised and drive effects, but there is no audio, music or voice yet: the biggest thing missing from the brief); the dialogue words are placeholders; the effects have no
unit tests (they are visual); the seated Knight is a posed cut-out on the cushion and was looked at only in a screenshot sequence; the Knight's walk, run, jump and dash clips were checked by baked-clip tests, not watched;
**this is a lab page, not the game**: the real throne hall in `/play` (its own geometry, the painted kitten billboard, the player rig, the day cycle, the quality tiers, pause, the post stack) is not connected, the
awakening is not offered in normal play, no completion flag is saved, and the quality-tier gating the plan promised is not built (the void and the dissolve have no Light/Minimal variants); no enter/leave leak check; the
heavy, air, throw and ice moves for the Knight were never built; keyboard only (no gamepad or touch); not watched by a person, so pacing, camera taste and balance are unjudged; this PC only.

## Stage record: connected to /play, and the main menu (2026-12-14)

What changed:
- **The act is playable from the real game.** In the castle's throne hall the interaction at the throne reads "Awaken the throne" (`awaken-throne`, action `{ kind: "encounter", id: "act1-rebirth" }`); using it dims the screen, the shell enters a new `encounter` phase (`shell-state.ts`), mounts the act over the held world (the game's own canvas stays built underneath with its loop stopped, so coming back is instant) and plays it. Finishing it (`onComplete`, four seconds after the final banner) sets the flag `act1-rebirth-complete` and returns the cat to the castle; Escape leaves part-way and sets nothing, so it starts again next time. After completion the throne offers "Look at the throne" (`look-throne-empty`) and the sleeping kitten's billboard is gone. The act is fetched only when the throne is used (`next/dynamic`), and the world's own sound is held for its duration.
- The encounter scene code moved from `app/lab/encounter/{arena,act1}` to `features/game/encounter/scene/{arena,act1}` (the lab pages are thin wrappers). `Act1Experience` takes `autoBegin`, `onComplete`, `onExit`; its test hooks (`window.__act1`, `window.__arena`) exist only in development.
- **Interaction conditions**: `when` on interactions and the `encounter` action (documented in `MAP_FORMAT.md`), applied in `player/offered.ts`.
- **A pre-existing bug found and fixed**: `progress/store.ts` validated every update through a JSON round trip, so *every* progress change (a story flag, a coin, an item) produced brand-new arrays; `collected` then changed identity, the shell's map memo recomputed, and the world disposed and rebuilt (`bakeGlass`, `chunkGeometry`, cloth `relax` in the profile): a 5.8 to 6.6 s stall on whispering to the kitten, and the same on the act's completion. The store now keeps unchanged parts as the same objects (`shareUnchanged`, tested). After the fix the same actions show no stall.
- **The main menu** (`shell/start-menu.tsx`, `start-menu-model.ts`, styles at the end of `game.css`) replaces the settings card with a game's front door, after the reference the user supplied (Kena's menu): the world stays bright behind it and drifts very slowly; the name of the game top left (wordmark and tagline); a short quiet list bottom left (New Game, or Continue when anything has been found or carried; Journey; Options) with a gold marker, underline and a line about the chosen entry; Journey lists the eight starting places with a note on the right; Options steps the cat, sound, picture quality, motion and time of day with left and right. Arrow keys or W and S choose, Enter or Space takes it, Escape goes back, the mouse and touch work; focus is the selection. Motion is off under reduced motion. The old card's unused CSS was removed.

Checked by command: `tsc --noEmit` clean; `eslint . --max-warnings=0` clean; `vitest run` 88 files / 1158 tests passed (new: the shell's encounter phase, the encounter action, the awakening offered until the act is played then the empty throne, story conditions, the store's sharing, the menu's model and keys); `npm run build` passed (exit 0).

Checked in the running game (headless Chrome, real key events, this PC): the menu in main, Journey and Options screens at 1280x720, 1920x1080 and 844x390 (arrows wrap, Enter, Escape returns to the remembered line, Right changes Picture quality, hover selects, Enter starts the game and the menu is gone); from the menu to the throne hall, the prompt "Awaken the throne" at the throne (and "Look at the throne" further down the carpet), E; **the whole act inside /play with real keys and no jumps** (walk up the carpet, all 16 states in order, dialogue, a fight with a bot and two test-hook pushes, sit, stand) ending back in the game with the flag set by the act itself, one canvas left, the throne prompt now "look-throne-empty", the cat walking again, and no console errors (frame time p50 16.7 ms, p95 18.2 ms; the longest frame 1.4 ms of background noise of the same size seen in idle runs, down from 6.7 s before the store fix); Escape leaving part-way (no flag, the awakening offered again); a lost fight (earlier). Defects found and fixed from looking and measuring: "Look at the throne" outranked the awakening at the throne; the act faded in from black and stayed black (a `max` that never let the fade fall); the lab's state readout showed to players; the store rebuild above; the tagline wrapped on a phone.

Not checked / known: **the act has its own stylised hall**, not the real castle's geometry (the real castle is held still underneath and returns unchanged), so the dissolve and the void do not eat the real castle; **still no audio in the act** (the world's sound is held while it plays); keyboard only (on a touch screen the throne says it needs a keyboard; no gamepad); the quality tiers do not gate the act's effects; the first use of the void's shaders hitches about 1.3 s; "Continue" was checked by unit test, not seen in a browser (each browser test starts with no progress); no enter/leave leak cycle beyond two exits; the first-load size of /play was not measured (the act is a separate chunk); real devices, Safari and Firefox untested; the menu's feel and look have not been judged by a person; the pause menu was not restyled.

## Follow-up (2026-12-14): the pause menu regression, and a sound toggle on the main menu

- **The pause menu was broken by my main menu**, not by anything old: both used the class names `cg-menu` and `cg-menu-value`, so the new absolutely-positioned full-screen `.cg-menu` overrode the pause menu's list (the hint was printed over "Resume" and the rows ran off the bottom of the screen). The main menu's classes are now all `cg-front-*`, and `menu-css.test.ts` fails if a class of the main menu's section is also declared anywhere before it, or if the start menu component uses a class that does not start `cg-front` (the guard that would have caught this).
- **The pause menu also had no answer to a short window** (a fixed 640 px card, centred, clipped at both ends): its title, gaps and row height now step down with the window's height (three breakpoints), it scrolls as a last resort, and a menu taller than the window starts at its top. Measured at 1920x1080, 1366x650, 1280x720, 1280x600, 844x390 and 740x360: all ten rows fully on screen, no overlap, no scrolling needed at any of them.
- **A sound toggle on the main menu**: a speaker button top right ("Sound On" in gold, "Sound Off" dim), and the `M` key on every menu screen (shown in the hints). It uses the shell's own `setSound` (mutes the bus, plays the toggle click, saves the setting), after unlocking the audio inside the key press or click so the confirming click is heard. Verified with real input: `M` and a click both flip it, the Options row and the pause menu show the same value, and in the game the audio bus reports `muted: true` with zero gain after starting with sound off.
- Checked by command: `tsc` clean, `eslint --max-warnings=0` clean, `vitest run` 89 files / 1163 tests, `npm run build` exit 0. Not checked: whether the menu's sound click is audible (the audio hook confirms the mute state and the request, not what a person hears), a real phone, the pause menu's look (its design was not changed, only its fit).
