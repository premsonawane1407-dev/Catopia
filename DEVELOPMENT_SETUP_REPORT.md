# Development Setup Report — AAA Tooling Pass (2026-12-02)

This records a request to install a broad set of game-development tooling, reference repositories, and
Claude Code skills into Catopia. Per that request's own instructions ("inspect the existing architecture
before installing or changing anything," "do not blindly duplicate skills or dependencies," "check
compatibility") and this project's own `AGENTS.md` workflow, the first step was a full inspection — and
most of what was requested turned out to already exist, carefully built and documented over many prior
sessions. This report documents what was found, what was genuinely added, what was deliberately **not**
added and why, and what remains open.

## 0. What already existed (read in full before changing anything)

- `docs/PROJECT_STATUS.md`, `docs/INSTALLED_SKILLS.md`, `docs/AI_SKILLS_LIST.txt`,
  `docs/TECHNICAL_DECISIONS.md`, `docs/KNOWN_ISSUES.md`, `AGENTS.md`, `skills-lock.json`.
- 31 Claude/Codex skills already installed under `.agents/skills/` (28 third-party, pinned by commit and
  content hash in `skills-lock.json`; 3 Catopia-specific, authored in-repo).
- Most of the requested npm packages already installed: `@react-three/fiber` 9.8.2, `@react-three/drei`
  10.7.9, `@react-three/postprocessing` 3.2.2, `postprocessing` 6.39.6, `zustand` 5.1.0, `@playwright/test`
  1.65.1, `three` 0.187.0, on Next.js 16.4.6 / React 19.3.1 / TypeScript 6.0.3.
- A mature, extensively-tested standalone HD-2D game (`features/game/`, `/play`) and a Community
  preview app (`app/community-preview/`, MapLibre-based map with an optional 3D-Earth mode) — see
  `docs/PROJECT_STATUS.md` for the full build history (Meowshore Beach, day/night cycle, procedural cat
  rendering, 731 passing tests as of this pass).

## 1. A real, concrete bug found and fixed first

**Claude Code could not see 26 of the 31 already-installed skills.** Claude Code loads skills from
`.claude/skills/`, not `.agents/skills/` (that location is for Codex). Only the 5 skills installed by
`npx skills add` on 2026-11-25 had a `.claude/skills/` entry (that CLI creates one as a side effect); the
other 26 — including all 3 Catopia-custom skills and the entire 18-skill `cesartevisual/threejs-skills`
collection — existed only in `.agents/skills/` and were invisible to this agent. **Fixed** by copying every
missing skill folder into `.claude/skills/<name>/`. See `docs/INSTALLED_SKILLS.md`'s "`.claude/skills/`
visibility" section for the follow-up note (some entries are now static copies, some are live symlinks
created by the `skills` CLI — they can drift apart if `.agents/skills/` is edited without re-copying).

**Separately found stale**: `catopia-3d-world-builder` described the game's cat as a GLB model with a
"quadruped rig" and "animation clips." The shipped game's cat is procedurally posed and ray-cast into
sprite sheets (`features/game/cat/`) — there is no GLB file or skeleton for it at all. Rewritten to
describe both of Catopia's actual 3D surfaces (the MapLibre Community Map and the React Three Fiber
standalone game) accurately; see the skill itself for detail.

## 2. Installed skills

| Skill | Source | Why |
|---|---|---|
| `r3f-physics` | `EnzeD/r3f-skills` @ `4a11805` (via `npx skills add`, matching project convention) | Genuinely new gap: no physics-engine skill existed, and `@react-three/rapier` was added in this same pass. Content is substantial (not a stub), version-matched to this project's exact React 19 / Fiber 9 / Rapier line. Passed the CLI's own automated risk checks (Gen: Safe, Socket: 0 alerts, Snyk: Low Risk). |

**Reviewed and deliberately not installed** (cloned to a scratch location, every `SKILL.md` read in full,
then discarded — not committed anywhere in this repo):

- `nonaxanon/r3f-skills` ("R3F Game Director") — 4 of its 7 skills (`r3f-debug-profiler`,
  `r3f-graphics-builder`, `r3f-qa-release`, `r3f-ui-designer`) are explicit, unauthored stubs ("the
  substance is not written yet"). Its `r3f-game-director` duplicates the role of the already-installed
  `threejs-game-director`. Installing it would violate this project's own "no empty/superficial skills"
  and "no duplicate skills" rules in two different ways at once.
- `Impertio-Studio/Three.js-Claude-Skill-Package` — real, non-stub, MIT-licensed content (29 skills), but
  it substantially re-covers ground the already-installed `cesartevisual/threejs-skills` collection
  provides. Its physics coverage (`threejs-impl-physics`, covering both cannon-es and Rapier) is broader
  but less precisely matched to this project's actual stack than `EnzeD/r3f-skills`' Rapier-only
  `r3f-physics`. Its `threejs-agents-*` ("model-optimizer", "scene-builder") entries were not evaluated
  further — revisit only if a concrete need surfaces.

## 3. Custom skills created (Catopia-specific, not generic)

The brief asked for 20 generic skills. Given 29 third-party skills already cover the large majority of
that ground (architecture, R3F, materials, lighting, animation, performance, debugging, testing,
deployment, accessibility, Supabase, frontend design), creating 20 more would have meant either shallow
duplicates or genuinely empty ones — both explicitly against the brief's own rules. Instead, 5 new skills
were written, each grounded in this project's actual code and history, not generic advice:

- **`feline-animation`** and **`animal-biomechanics`** — given highest priority per the request's own
  Phase 5. `animal-biomechanics` is general feline anatomy/gait reference (joint structure — the wrist/hock
  distinction, weight distribution, walk/trot/gallop/turn/jump mechanics, idle behaviors, common
  "robotic cat" mistakes). `feline-animation` documents Catopia's actual procedural pose/ray-cast pipeline
  (`features/game/cat/model.ts`/`poses.ts`/`render.ts`, `features/game/player/stride.ts`/`air.ts`) and its
  already-learned, hard-won lessons: hock/wrist articulation in the walk refinement, the `gait-check.ts`
  zero-slide verification, the mass-steadiness quality rubric, and documented compromises (the
  stopping-step snap, the foot-lock tradeoff) that a new session should know about before "fixing" them
  as if they were undiscovered bugs.
- **`catopia-game-qa`** — the project's own established split between Vitest-testable rules and
  browser-verified rendering/feel, the `window.__catopia` debug-hook inventory, and the "Checked by
  command" / "Checked in the running game" / "Not checked" reporting structure `docs/PROJECT_STATUS.md`
  already uses throughout.
- **`catopia-performance-budgets`** — measured baselines from this project's own history (56 draw calls,
  ~7 ms/frame Full tier; the quality-tier governor's exact thresholds; the ~1.4 MB first-load number) and
  the specific techniques that got there (merge-by-surface-key batching, one shared live object instead
  of 60 Hz React props for the day/night clock, analytic single-fetch shaders).
- **`catopia-game-debugging`** — root causes already diagnosed once in this codebase (the React Strict
  Mode double-invoke behind the Map's 3D-exit crash, MapLibre's synchronous-throw-from-callback pattern,
  `setPointerCapture` on a synthetic pointer, colliders authored for a fixed camera later hiding the
  player) so the next session doesn't rediscover them from scratch.

A sixth candidate, a generic "game-ai" skill, was considered and **not** written: the current NPC system
(`features/game/cat/npc-strip.ts`, `npcSchema` in the map schema) is a stationary sit/idle cat with
dialogue text, with no pathfinding or behavior system to document yet. Writing a skill about AI behavior
for a feature that doesn't have any yet would itself be the "empty/superficial skill" the brief warns
against — better to add this once there's a real system to describe.

## 4. Downloaded reference repositories

`dev-resources/` (gitignored — reference only, never imported wholesale; re-fetch with
`node scripts/setup-dev-resources.mjs`), shallow clones (`--depth 1`), verified present:

| Repo | Size |
|---|---|
| `pmndrs/react-three-fiber` | 7.0 MB |
| `pmndrs/drei` | 49 MB |
| `pmndrs/react-three-rapier` | 1.9 MB |
| `pmndrs/react-postprocessing` | 1.9 MB |
| `microsoft/playwright` | 110 MB |
| `theatre-js/theatre` | 16 MB |
| `pmndrs/racing-game` | 28 MB |

212 MB total. Added `dev-resources/` to `.gitignore` so none of this — or its own licenses/history — ends
up inside Catopia's repository.

## 5. Installed packages

| Package | Version | Why |
|---|---|---|
| `@react-three/rapier` | latest compatible | Peer-checked first (`react ^19`, `three >=0.159.0`, `@react-three/fiber ^9.0.4` — all satisfied by this project's existing versions). No physics engine existed in the game before this; the existing collision system (`features/game/player/colliders.ts`) is a deliberately simple 2D circle/box system that stays as-is — this is available for future work that genuinely needs rigid-body physics, not a replacement for what's working. |
| `three-mesh-bvh` | latest compatible | Was already present transitively (via `@react-three/drei`); added as a direct dependency since it's now explicitly in scope and relying on a transitive dependency for a direct `import` would be fragile. |
| `@theatre/core`, `@theatre/studio` | 0.7.2 | Not previously installed; no peer conflicts (`@theatre/studio` only requires `@theatre/core`, any version). Not yet wired into anything — available for future animation/cinematics tooling. |

A pre-existing **critical severity** `npm audit` finding (`cross-spawn` 7.0.0–7.0.6, a Windows batch-file
command-injection advisory, pulled in transitively by `eslint` and `@react-three/drei`'s `cross-env`
dependency — not introduced by this pass) was fixed with `npm audit fix`. 0 vulnerabilities now reported.

## 6. Project structure

Not restructured. `AGENTS.md` gained one new short section ("Working as a specialist team") pointing at
the skill inventory for discipline-specific work and adding two rules not already covered (avoid a new
dependency when existing tooling covers the need; measure a performance claim) — nothing existing was
reworded or removed. No new top-level directories beyond `dev-resources/` (gitignored, reference-only).

## 7. Compatibility verification

Run after every dependency change, not assumed:

- `npx tsc --noEmit` — exit 0, no output.
- `npx eslint .` — exit 0, no output.
- `npx vitest run` — 59 files, 731 tests passed.
- `npm run build` (`next build --webpack`) — exit 0; all 5 routes (`/`, `/_not-found`, `/community-preview`,
  `/lab/look-test`, `/play`) built successfully.
- `npm audit` — 0 vulnerabilities (after the fix above).

## 8. Remaining limitations / explicitly not done

- **Playwright browsers**: `npx playwright install` was run (official install procedure) — check this
  report's accompanying session message for whether it finished; browser binaries are a large download
  and this report was written before confirming completion in the interest of not blocking everything else
  on it.
- `@react-three/rapier`, `three-mesh-bvh`, `@theatre/core`/`@theatre/studio` are installed but **not wired
  into any game system** — adding them to `package.json` was the scope of this pass; integrating physics
  or a Theatre.js timeline into actual gameplay is separate, substantial work with its own design
  questions (does any current system actually need rigid-body physics yet, given the existing collision
  system works?) that shouldn't be answered by installing a package.
- No `game-ai`/pathfinding skill or system — see §3.
- The `.claude/skills/` vs `.agents/skills/` duplication (copies for 26+5 new, live symlinks for the
  6 CLI-installed ones) is a real, now-documented inconsistency, not a clean solution — see
  `docs/INSTALLED_SKILLS.md`. A better fix (a single source of truth Claude Code can read directly, or a
  sync script) is worth considering but wasn't built here since it wasn't asked for and touches tooling
  conventions beyond this pass's scope.
- Nothing in this pass has been committed to git.

## 9. Recommended next steps

1. Confirm the Playwright browser install finished (or re-run `npx playwright install` if not) and write
   an actual first Playwright test using the already-installed `playwright` skill — none exists yet despite
   the dependency and skill being present since 2026-11-25.
2. If/when a real need for rigid-body physics appears (not just "we installed the package"), wire
   `@react-three/rapier` in incrementally against one concrete system, using the new `r3f-physics` skill,
   rather than migrating the existing working collision system wholesale.
3. Consider a small sync script or a documented single-source convention for `.claude/skills/` vs.
   `.agents/skills/` so the next skill update doesn't silently drift between the two.
4. Revisit a `game-ai`/NPC-behavior skill once the NPC system grows past static sit/idle + dialogue.
