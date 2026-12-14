// The map data format (version 1): everything that makes one area of the game, as plain data. A map is a JSON
// document; `loadMap` (load-map.ts) checks it against this schema and builds from it the things the game runs on
// (model placements, colliders, lights, the camera preset, interactions). Nothing about a particular street is
// written in code: a second area is a second document.
//
// What the format covers today: terrain, spawn, walkable area, houses (expanded into wall pieces), single pieces,
// street lamps, light halos, code-built props, bunting, wall notices, a hanging sign, a cat in a window,
// interactions, extra colliders and the camera preset. Not yet: per-cell terrain materials, triggers and doors
// that move the player to another map (the scene-transition work comes later in Phase 3), and a day/night clock
// stored in the map.
import { z } from "zod";
import { PIECE_NAMES } from "../pieces";

export const MAP_FORMAT_VERSION = 1;

/** The kinds of ground. Order matters: the number is what the ground shader reads from the terrain grid. */
export const SURFACES = ["cobbles", "road", "paving", "grass", "dirt", "bed", "water", "sand", "rock", "planks"] as const;
export type Surface = (typeof SURFACES)[number];

const num = z.number();
const int = z.number().int();
const vec3 = z.tuple([num, num, num]);

export const boundsSchema = z
  .strictObject({ minX: num, maxX: num, minZ: num, maxZ: num })
  .refine((b) => b.minX < b.maxX && b.minZ < b.maxZ, { message: "bounds must have min below max on both axes" });

/** A fixed tilted perspective camera, and how far it may drift while following the cat. */
export const cameraSchema = z.strictObject({
  fov: num.min(10).max(90),
  pitch: num.min(5).max(85),
  distance: num.positive().max(60),
  /** About how much of the window height the cat covers: smaller makes the world larger around it (the street: 0.115). */
  catScreen: num.min(0.03).max(0.3).default(0.115),
  /** What the camera looks at when the cat is at the spawn point. */
  target: vec3,
  /** The area the camera's focus may move over. */
  follow: boundsSchema,
  /**
   * Parts of the world seen from a third-person camera instead of the diorama's: low behind the cat, a wide lens, the room's depth ahead of it (the castle's
   * inside). It blends in over `margin` from the rect's edge, so walking in through a door is a smooth swoop, never a cut. `interior` is how far the place's own
   * light replaces the day's there (0 to 1), blended the same way. See player/chase-camera.ts.
   */
  chase: z
    .array(
      z.strictObject({
        id: z.string().min(1),
        rect: boundsSchema,
        margin: num.min(0.5).max(12).optional(),
        /** The lens, in degrees (vertical). */
        fov: num.min(30).max(85).default(52),
        /** About how much of the window height the cat covers: the diorama's is 0.12 to 0.17, a third-person view is bigger. */
        catScreen: num.min(0.1).max(0.5).default(0.26),
        /** Degrees the camera looks down. */
        pitch: num.min(0).max(40).default(7),
        /** Where the cat stands on the screen, from -1 (the bottom edge) to 1 (the top). */
        catY: num.min(-0.9).max(0.6).default(-0.45),
        interior: num.min(0).max(1).default(1),
      }),
    )
    .default([]),
  /** Parts of the world with their own framing, added to the situation's shot with soft edges (see player/camera-director.ts). */
  zones: z
    .array(
      z.strictObject({
        id: z.string().min(1),
        rect: boundsSchema,
        margin: num.min(0.5).max(12).optional(),
        shot: z.strictObject({
          pitch: num.min(-9).max(9).optional(),
          height: num.min(-0.8).max(0.8).optional(),
          ahead: num.min(-1).max(1.5).optional(),
          tau: num.min(-0.2).max(1).optional(),
          bias: z.strictObject({ x: num.min(-1.8).max(1.8).optional(), z: num.min(-1.8).max(1.8).optional() }).optional(),
        }),
      }),
    )
    .default([]),
});

const layer = z.enum(["world", "framing"]).optional();

/** One stroke of ground painted over what is under it: a rectangle or a disc of one surface. Water is also a wall to the cat. */
export const paintSchema = z
  .strictObject({
    /** The surface to paint; left out, only the height changes. */
    surface: z.enum(SURFACES).optional(),
    /** Raises (or lowers) the ground to this height, in world units above the base level. */
    height: num.min(0).max(8).optional(),
    rect: boundsSchema.optional(),
    circle: z.strictObject({ x: num, z: num, r: num.positive() }).optional(),
    /** An oval: centre and the two radii. */
    ellipse: z.strictObject({ x: num, z: num, rx: num.positive(), rz: num.positive() }).optional(),
    /**
     * A smooth winding strip: a curve through the points, each with the strip's width there (a canal that widens into a pond).
     * `wobble` (world units) nudges the edge about so a shore is not a perfect curve.
     */
    path: z.strictObject({ points: z.array(z.tuple([num, num, num.positive()])).min(2).max(60), wobble: num.min(0).max(1.5).default(0) }).optional(),
    /** A smooth closed outline through the points (a lawn, a landing, a pond), with the same `wobble`. */
    blob: z.strictObject({ points: z.array(z.tuple([num, num])).min(3).max(60), wobble: num.min(0).max(1.5).default(0) }).optional(),
    /**
     * A flight of stairs over the rectangle: the height goes from `from` to `to` along `axis` in treads of `tread` world
     * units deep (the first tread is one step up from `from`). Use it with a surface for the stone the steps are made of.
     */
    stairs: z.strictObject({ axis: z.enum(["x", "z"]), from: num.min(0).max(8), to: num.min(0).max(8), tread: num.min(0.125).max(1).default(0.25) }).optional(),
  })
  .refine((p) => p.surface !== undefined || p.height !== undefined || p.stairs !== undefined, { message: "a stroke must change the surface, the height or both" })
  .refine((p) => p.rect !== undefined || p.circle !== undefined || p.ellipse !== undefined || p.path !== undefined || p.blob !== undefined, { message: "a stroke needs a rect, a circle, an ellipse, a path or a blob" });

export const houseSchema = z
  .strictObject({
    x0: num,
    cols: int.min(1).max(24),
    zFront: num,
    depth: int.min(1).max(8),
    style: z.enum(["stone", "wood"]),
    /** One string per floor, one letter per column: c corner, w wall, d door, a / b / s windows. */
    floors: z.array(z.string().regex(/^[cwdabs]+$/)).min(1).max(6),
    roof: z.enum(PIECE_NAMES),
    /** The roof tiles: terracotta (the default for steep roofs), slate (blue-grey), moss, or the seaside teal, mustard and coral. */
    roofColor: z.enum(["terracotta", "slate", "moss", "teal", "mustard", "coral"]).optional(),
    roofScaleY: num.positive().optional(),
    chimneyAt: int.min(0).optional(),
    /** A flower box under every shuttered or glazed window (the small ones have no sill for one). */
    windowBoxes: z.boolean().optional(),
    /** Roof dormers on the front slope, at these columns. */
    dormers: z.array(int.min(0)).optional(),
    /** A wooden balcony across columns `from` to `to` (inclusive) at the floor `floor` (1 is the first floor above the ground floor). */
    balcony: z.strictObject({ floor: int.min(1).max(4), from: int.min(0), to: int.min(0) }).optional(),
    /** Ivy and climbing roses up the front wall at these columns, `height` floors tall. */
    ivy: z.array(z.strictObject({ col: int.min(0), height: num.min(0.5).max(4).default(1.6) })).optional(),
  })
  .refine((h) => h.floors.every((row) => row.length === h.cols), { message: "every floor row needs one letter per column" })
  .refine((h) => h.chimneyAt === undefined || h.chimneyAt < h.cols, { message: "the chimney must stand over one of the columns" });

export const pieceSchema = z.strictObject({
  piece: z.enum(PIECE_NAMES),
  position: vec3,
  rotationY: num.optional(),
  scale: z.union([num.positive(), z.tuple([num.positive(), num.positive(), num.positive()])]).optional(),
  /** "framing" objects ride with the camera in the screen's corners and are never solid. */
  layer,
  /** False for a piece the cat can walk through. */
  solid: z.boolean().optional(),
});

export const lampSchema = z.strictObject({
  /** The lamp's head: where its light and halo are. The post stands under it. */
  head: vec3,
  postScale: num.positive().default(1.35),
  glowSize: num.positive().default(1.7),
});

export const glowSchema = z.strictObject({ position: vec3, size: num.positive(), kind: z.enum(["far", "foreground"]) });

export const crateSchema = z.strictObject({ position: vec3, rotationY: num, size: num.positive(), layer });
export const barrelSchema = z.strictObject({ position: vec3, scale: num.positive(), layer });
export const produceSchema = z.strictObject({ position: vec3, rotationY: num, seed: int });
export const potSchema = z.strictObject({ position: vec3, seed: int, scale: num.positive(), layer });

/** A striped canvas awning over a shop front: it hangs from the wall at `position` (its top edge, in the middle) and slopes down and out. */
export const awningSchema = z.strictObject({
  position: vec3,
  /** Turn about the vertical axis: 0 faces +z, the way the street's front walls do. */
  rotationY: num.optional(),
  width: num.min(0.3).max(6),
  /** How far it reaches out from the wall. */
  reach: num.min(0.15).max(1.2).default(0.45),
  /** How far its outer edge sits below the wall edge. */
  drop: num.min(0).max(0.6).default(0.16),
  /** The two stripe colours. */
  colors: z.tuple([z.string().regex(/^#[0-9a-f]{6}$/), z.string().regex(/^#[0-9a-f]{6}$/)]),
  layer,
});

/** A window flower box (built from the houses' `windowBoxes`; the same shape can also be placed directly). */
export const planterSchema = z.strictObject({ position: vec3, rotationY: num.optional(), width: num.min(0.1).max(2), seed: int });

/** A cluster of flowers and leaves on the ground (not solid): a shrub in bloom, in the colours of a cottage garden. */
export const flowerClusterSchema = z.strictObject({ position: vec3, radius: num.min(0.1).max(1.2).default(0.35), seed: int });

/**
 * A stone arch bridge over water, with a hump-backed roadway and parapets. `position` is the middle of the span on the water
 * line; the bridge runs along `axis`. The roadway rises from `endHeight` (a little above the banks) to `midHeight` in the middle.
 */
export const bridgeSchema = z.strictObject({
  position: vec3,
  axis: z.enum(["x", "z"]).default("x"),
  length: num.min(2).max(14),
  width: num.min(1.4).max(5),
  endHeight: num.min(0.2).max(3).default(0.95),
  midHeight: num.min(0.3).max(3.5).default(1.25),
  /** The opening under the arch: its width along the bridge, and how high it rises above the water. */
  archSpan: num.min(1).max(12).optional(),
  archRise: num.min(0.3).max(2.5).default(0.85),
});
/** A small wooden rowing boat with a pointed bow, seats and planks, floating at `position`. */
export const boatSchema = z.strictObject({ position: vec3, rotationY: num.optional(), scale: num.positive().default(1) });

/**
 * A leafy tree or bush, built in code ("wood" and "fir" are cheap woodland trees for the edge of the world): an "oak" (thick trunk, branches, a wide layered canopy of leaf clusters in several greens
 * with yellow-green highlights), a smaller "round" tree, a "bush" (a low mound of leaf clusters) or a "flowering" bush. `scale`
 * scales the whole thing; `seed` makes each one different.
 */
export const treeSchema = z.strictObject({ position: vec3, kind: z.enum(["oak", "round", "bush", "flowering", "wood", "fir"]).default("oak"), scale: num.min(0.3).max(3).default(1), seed: int });

/** A clump of reeds with a few cattails at the water's edge (not solid). */
export const reedSchema = z.strictObject({ position: vec3, radius: num.min(0.2).max(2).default(0.5), seed: int });
/** A few mossy boulders together on a bank (not solid); `scale` scales the group. */
export const rockSchema = z.strictObject({ position: vec3, scale: num.min(0.3).max(3).default(1), seed: int });
/** Lily pads floating on the water, some with a flower; `position` is on the water. */
export const lilySchema = z.strictObject({ position: vec3, radius: num.min(0.3).max(2.5).default(0.8), seed: int });
/** A wooden mooring post on a quay or a bank, with a rope ring; `height` is above the ground it stands on. */
export const postSchema = z.strictObject({ position: vec3, height: num.min(0.3).max(1.6).default(0.6), seed: int });

/** A small dormer window set into a roof's front slope: `position` is the middle of its base on the slope. */
export const dormerSchema = z.strictObject({ position: vec3, width: num.min(0.2).max(1).default(0.4), roof: z.string().regex(/^#[0-9a-f]{6}$/) });
/** A wooden balcony with a railing, sticking out from a front wall: `position` is its left end at the wall, at floor level. */
export const balconySchema = z.strictObject({ position: vec3, width: num.min(0.5).max(6), depth: num.min(0.2).max(1).default(0.4) });
/** Ivy with a few roses on a front wall: `position` is the foot of its left edge, on the wall's face. */
export const ivySchema = z.strictObject({ position: vec3, width: num.min(0.3).max(3).default(0.9), height: num.min(0.4).max(5), seed: int });
/** A hanging shop sign on a bracket; the picture says what the shop is. */
export const signSchema = z.strictObject({ position: vec3, kind: z.enum(["paw", "cup", "bread"]).default("paw") });

/** A public notice board on two posts with pinned papers; `position` is the middle of its foot. */
export const noticeBoardSchema = z.strictObject({ position: vec3, rotationY: num.optional(), seed: int });
/** A wooden signpost with arrow-shaped planks pointing different ways. */
export const signpostSchema = z.strictObject({ position: vec3, rotationY: num.optional(), seed: int });
/** A vintage bicycle leaning on its stand; its length runs along x before it is turned. */
export const bicycleSchema = z.strictObject({ position: vec3, rotationY: num.optional(), seed: int });

/** A round café table with a few things on it. */
export const tableSchema = z.strictObject({ position: vec3, radius: num.min(0.15).max(0.6).default(0.3), seed: int });
/** A wooden café chair; at rotation 0 its seat faces +z, and it turns the way the table is. */
export const chairSchema = z.strictObject({ position: vec3, rotationY: num.optional() });
/** A large striped parasol on a pole; `position` is the pole's foot. */
export const umbrellaSchema = z.strictObject({
  position: vec3,
  radius: num.min(0.5).max(2.5).default(1.2),
  height: num.min(1.2).max(2.4).default(1.65),
  colors: z.tuple([z.string().regex(/^#[0-9a-f]{6}$/), z.string().regex(/^#[0-9a-f]{6}$/)]),
});
/** A freestanding A-frame chalkboard with a few chalk marks. */
export const chalkboardSchema = z.strictObject({ position: vec3, rotationY: num.optional(), seed: int });
/** A stone cat on a round pedestal, like the one on the fountain; `position` is the foot of the pedestal. */
export const statueSchema = z.strictObject({ position: vec3, rotationY: num.optional(), scale: num.positive().default(1) });

/** A wooden pier or boardwalk: planks on posts a little above the water, walkable. `position` is its middle; it runs along `axis`. */
export const dockSchema = z.strictObject({
  position: z.tuple([num, num]),
  axis: z.enum(["x", "z"]),
  length: num.min(1).max(40),
  width: num.min(0.8).max(6),
  /** The height of the planks above the water (a cat walks up a step of about 0.18, so a pier stays low and is walked onto from the sand). */
  height: num.min(0.08).max(0.18).default(0.16),
  /** Rope rails along the sides, with posts. */
  rails: z.boolean().default(true),
  seed: int,
});
/** A lighthouse: a stone footing, a tall tower in white and terracotta bands, a gallery and a lantern room. `position` is the middle of its foot. */
export const lighthouseSchema = z.strictObject({ position: z.tuple([num, num]), scale: num.min(0.5).max(2).default(1), seed: int });
/** A coconut palm with a curved trunk and a crown of fronds that sway. */
export const palmSchema = z.strictObject({ position: vec3, scale: num.min(0.4).max(2).default(1), lean: num.min(0).max(1).default(0.3), seed: int });
export const DECOR_KINDS = ["lounger", "towel", "sandcastle", "bucket", "shell", "starfish", "driftwood", "buoy", "net", "basket", "crabpot", "footprints", "rowboat", "ringbuoy", "anchor", "seaweed", "pebbles", "tidepool", "treasure", "bottle", "fishrack", "beachgrass", "rodrack", "shelf", "rug", "counter", "lens", "crystal", "glowshroom", "cavemouth"] as const;
/** A small thing of the seaside (see DECOR_KINDS), built in code and merged with the rest; `scale` and `seed` make each one different. */
export const decorSchema = z.strictObject({ kind: z.enum(DECOR_KINDS), position: vec3, rotationY: num.default(0), scale: num.min(0.2).max(4).default(1), seed: int });
/** A boat that rides the water (bobs, rolls and swings a little). */
export const fishingBoatSchema = z.strictObject({ id: z.string().min(1).optional(), kind: z.enum(["fishing", "sail", "row"]), position: vec3, rotationY: num.default(0), scale: num.min(0.5).max(3).default(1), seed: int });
/** A little flock or family of animals that live in the scene: gulls (they stand, peck and take off) and crabs (they scuttle sideways). They never come near the cat's path on purpose, and cannot be fed or touched. */
export const creatureSchema = z.strictObject({ kind: z.enum(["gull", "crab", "butterfly"]), position: vec3, radius: num.min(0.5).max(12).default(2), count: int.min(1).max(12).default(3), seed: int });

/** A character cat who stays where it is: it sits or stands in its own coat, facing one of the eight directions, and is solid (a small round shape). Its words are an interaction with the same place. */
export const npcSchema = z.strictObject({
  id: z.string().min(1),
  /** The name shown over its lines. */
  name: z.string().min(1).max(40),
  position: vec3,
  /** One of the coats of the cat maker (marmalade, storm, midnight, tuxedo, patches, biscuit). */
  coat: z.string().min(1),
  direction: int.min(0).max(7).default(0),
  pose: z.enum(["sit", "idle"]).default("sit"),
  /** Smaller (a kitten) or larger. */
  scale: num.min(0.6).max(1.3).default(1),
});

/** Something lying about to pick up (it is drawn as a small glinting thing, and has a matching "collect" interaction). */
export const collectibleSchema = z.strictObject({ id: z.string().min(1), name: z.string().min(1).max(60), item: z.string().min(1), kind: z.enum(["shell", "starfish", "sanddollar", "seaglass", "pearl", "chest", "bottle"]), position: vec3, rotationY: num.default(0), coins: int.min(1).max(99).optional(), seed: int.default(1) });

// ---------------------------------------------------------------- The Forgotten Kingdom: a small gothic castle in the jungle and its throne hall, built in code (world/kingdom/)
const xz = z.tuple([num, num]);
/**
 * The castle's outside. `position` is the foot of the stair in front of the great doors, on the ground; the castle stands behind it (to the north,
 * facing +z like every building in the world) and everything about it (towers, walls, porch, steps, statues, torch stands) is laid out from there
 * in world/kingdom/layout.ts, so what is drawn and what is solid always agree.
 */
export const forgottenGateSchema = z.strictObject({ position: xz, seed: int });
/**
 * The throne hall, with its side chambers and hidden vault: laid out in world/kingdom/plan.ts and layout.ts in a frame of its own (x across the hall, z along it,
 * the great doors at +z and the throne at -z). `position` is where that frame's origin stands in the map (the middle of the hall's length), so the hall stands
 * inside the castle whose front wall is at the gate; the floor is the ground's height there.
 */
export const throneHallSchema = z.strictObject({ seed: int, position: xz.default([0, 0]) });
/** A scatter of small things on the ground (not solid): fallen leaves, stones, grass tufts, cracks in the paving, moss and old scraps, spread over a disc. */
export const scatterSchema = z.strictObject({ center: xz, radius: num.min(0.5).max(20), count: int.min(1).max(400), kinds: z.array(z.enum(["leaf", "stone", "tuft", "crack", "moss", "scrap"])).min(1), seed: int });
export const kingdomSchema = z.strictObject({
  gate: forgottenGateSchema.optional(),
  hall: throneHallSchema.optional(),
  scatter: z.array(scatterSchema).default([]),
});

export const buntingSchema = z.strictObject({ from: vec3, to: vec3, sag: num, flags: int.min(1).max(60), size: num.positive() });
export const posterSchema = z.strictObject({ position: vec3, seed: int, rotationZ: num });

export const colliderSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("box"), id: z.string().min(1), x: num, z: num, hx: num.positive(), hz: num.positive(), height: num.positive().optional() }),
  z.strictObject({ kind: z.literal("circle"), id: z.string().min(1), x: num, z: num, r: num.positive(), height: num.positive().optional() }),
]);

const itemCount = z.strictObject({ item: z.string().min(1), count: int.min(1).max(99).optional() });
/** When a line of speech applies: what the pack must hold, which flags must (not) be set, how many coins. */
const itemKind = z.enum(["tool", "bait", "food", "fish", "shell", "treasure", "key", "charm", "junk"]);
const conditionSchema = z.strictObject({ has: z.array(itemCount).optional(), hasKind: z.strictObject({ kind: itemKind, count: int.min(1).max(99) }).optional(), flags: z.array(z.string().min(1)).optional(), notFlags: z.array(z.string().min(1)).optional(), coins: int.min(0).optional() });
/** What speaking a line does: hands over or takes items and coins, sets story flags. */
const effectSchema = z.strictObject({ give: z.array(itemCount).optional(), take: z.array(itemCount).optional(), takeKind: z.strictObject({ kind: itemKind, count: int.min(1).max(99) }).optional(), coins: int.min(1).max(999).optional(), setFlags: z.array(z.string().min(1)).optional() });
export const dialogueLineSchema = z.strictObject({ when: conditionSchema.optional(), text: z.string().min(1).max(420), effect: effectSchema.optional() });

/** What an "act" interaction does (see player/interactions.ts). */
export const actionSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("collect"), id: z.string().min(1) }),
  z.strictObject({ kind: z.literal("talk"), dialogue: z.array(dialogueLineSchema).min(1).max(12) }),
  z.strictObject({ kind: z.literal("shop"), shop: z.string().min(1) }),
  z.strictObject({ kind: z.literal("fish"), spot: z.string().min(1), cast: z.strictObject({ x: num, z: num }) }),
  z.strictObject({ kind: z.literal("ride"), boat: z.string().min(1), bounds: boundsSchema }),
  z.strictObject({ kind: z.literal("feed") }),
  /** Starts a story encounter (Act I: the throne wakes); the shell hosts it, and its id is the flag that marks it played (`<id>-complete`). */
  z.strictObject({ kind: z.literal("encounter"), id: z.string().regex(/^[a-z0-9-]+$/) }),
]);

export const interactableSchema = z.strictObject({
  id: z.string().min(1),
  x: num,
  z: num,
  radius: num.positive(),
  label: z.string().min(1).max(80),
  verb: z.enum(["sit", "sleep", "look", "travel", "act"]),
  /** For "act": what happens, and whether the cat first walks to its spot and sits there (fishing, a boat ride) or acts where it stands. */
  action: actionSchema.optional(),
  /** Offered only while these story flags are (not) set: the same conditions a line of speech can have (flags / notFlags). */
  when: z.strictObject({ flags: z.array(z.string().min(1)).optional(), notFlags: z.array(z.string().min(1)).optional() }).optional(),
  settle: z.boolean().optional(),
  /**
   * For "travel": the map the way leads to, and where the cat arrives in it. With `walk`, the way is walked through: stepping within
   * that many units of the interaction's spot, heading toward it, takes the cat through with nothing to press (a doorway, the end of a road).
   */
  travel: z.strictObject({ map: z.string().regex(/^[a-z0-9-]+$/), x: num, z: num, direction: int.min(0).max(7), walk: num.positive().optional() }).optional(),
  /** For "look": the line that appears. */
  text: z.string().max(240).optional(),
  /** Where the cat walks to first. Left out, the middle of the circle. */
  approach: z.strictObject({ x: num, z: num }).optional(),
  /** The direction (0 to 7) the cat faces there. */
  facing: int.min(0).max(7).optional(),
});

export const mapSchema = z.strictObject({
  format: z.literal(MAP_FORMAT_VERSION),
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1).max(80),
  /** Invented or approximate places must say so; the game shows this wherever the area is named. */
  sample: z.boolean(),
  camera: cameraSchema,
  /** The ground: one tiled surface over a rectangle centred on `center`. */
  terrain: z.strictObject({
    size: z.tuple([num.positive(), num.positive()]),
    center: z.tuple([num, num]).optional(),
    /** What the ground is where nothing has been painted. */
    surface: z.enum(SURFACES),
    /** How many times the 128-texel ground tile repeats across the width (the street's cobbles: 13.1 over 40 units). */
    repeat: num.positive(),
    /** Side of one square of the terrain grid, in world units. */
    cell: num.min(0.025).max(2).default(0.5),
    /** True for a seaside map: wide water is drawn as turquoise shallows into deep sea, and sand gets a wet band at the tide line. */
    sea: z.boolean().default(false),
    /** The look of the ground and walls: the village's chunky pixel textures, or smooth realistic ones (the Forgotten Kingdom). */
    look: z.enum(["pixel", "realistic"]).default("pixel"),
    /** What raised ground is faced with: built stone (the village) or natural rock (cliffs). */
    wall: z.enum(["stone", "rock", "wood", "plaster"]).default("stone"),
    /** Painted in order, later strokes over earlier ones. */
    paint: z.array(paintSchema).default([]),
  }),
  /** The strip the cat may walk on. */
  walkBounds: boundsSchema,
  spawn: z.strictObject({ x: num, z: num, direction: int.min(0).max(7) }),
  houses: z.array(houseSchema),
  /** The window with a cat silhouette watching the street. */
  watcher: z.strictObject({ x: num, level: int.min(0), key: z.enum(["a", "b", "s"]) }).optional(),
  pieces: z.array(pieceSchema),
  lamps: z.array(lampSchema),
  glows: z.array(glowSchema),
  props: z.strictObject({
    crates: z.array(crateSchema),
    barrels: z.array(barrelSchema),
    produce: z.array(produceSchema),
    pots: z.array(potSchema),
    awnings: z.array(awningSchema).default([]),
    planters: z.array(planterSchema).default([]),
    tables: z.array(tableSchema).default([]),
    chairs: z.array(chairSchema).default([]),
    umbrellas: z.array(umbrellaSchema).default([]),
    chalkboards: z.array(chalkboardSchema).default([]),
    statues: z.array(statueSchema).default([]),
    flowers: z.array(flowerClusterSchema).default([]),
    trees: z.array(treeSchema).default([]),
    noticeBoards: z.array(noticeBoardSchema).default([]),
    signposts: z.array(signpostSchema).default([]),
    bicycles: z.array(bicycleSchema).default([]),
    dormers: z.array(dormerSchema).default([]),
    balconies: z.array(balconySchema).default([]),
    ivy: z.array(ivySchema).default([]),
    bridges: z.array(bridgeSchema).default([]),
    boats: z.array(boatSchema).default([]),
    reeds: z.array(reedSchema).default([]),
    rocks: z.array(rockSchema).default([]),
    lilies: z.array(lilySchema).default([]),
    posts: z.array(postSchema).default([]),
  }),
  /** How the place is lit: out in the open (the time of day), indoors (a warm room, lamplight), in a cave (dark, with glowing things) or under the castle's moon. */
  mood: z.enum(["outdoor", "indoor", "cave", "moonlit"]).default("outdoor"),
  /** The Forgotten Kingdom, built in code: a castle's outside in the jungle and the throne hall (both optional), and litter on the ground. */
  kingdom: kingdomSchema.default({ scatter: [] }),
  /** What the place sounds like: how loud the sea, the wind and the gulls are (0 to 1), and the kind of room, if it is one. */
  ambience: z.strictObject({ sea: num.min(0).max(1).default(0), wind: num.min(0).max(1).default(0), gulls: num.min(0).max(1).default(0), room: z.enum(["none", "shop", "tower", "cave", "hall"]).default("none") }).default({ sea: 0, wind: 0, gulls: 0, room: "none" }),
  /** The seaside: piers, lighthouses, palms, small decorations, boats and animals (all optional). */
  coast: z.strictObject({
    docks: z.array(dockSchema).default([]),
    lighthouses: z.array(lighthouseSchema).default([]),
    palms: z.array(palmSchema).default([]),
    decor: z.array(decorSchema).default([]),
    boats: z.array(fishingBoatSchema).default([]),
    creatures: z.array(creatureSchema).default([]),
    npcs: z.array(npcSchema).default([]),
    collectibles: z.array(collectibleSchema).default([]),
  }).default({ docks: [], lighthouses: [], palms: [], decor: [], boats: [], creatures: [], npcs: [], collectibles: [] }),
  bunting: z.array(buntingSchema),
  posters: z.array(posterSchema),
  sign: z.strictObject({ position: vec3 }).optional(),
  /** More hanging signs (the one above is the bakery's paw sign). */
  signs: z.array(signSchema).default([]),
  /** Extra solid things that are not model pieces or props (invisible walls, say). */
  colliders: z.array(colliderSchema),
  interactables: z.array(interactableSchema),
});

export type MapData = z.infer<typeof mapSchema>;
export type MapCamera = z.infer<typeof cameraSchema>;
export type PaintStroke = z.infer<typeof paintSchema>;
export type HouseSpec = z.infer<typeof houseSchema>;
export type PieceSpec = z.infer<typeof pieceSchema>;
export type CrateSpec = z.infer<typeof crateSchema>;
export type BarrelSpec = z.infer<typeof barrelSchema>;
export type ProduceSpec = z.infer<typeof produceSchema>;
export type PotSpec = z.infer<typeof potSchema>;
export type AwningSpec = z.infer<typeof awningSchema>;
export type PlanterSpec = z.infer<typeof planterSchema>;
export type TableSpec = z.infer<typeof tableSchema>;
export type ChairSpec = z.infer<typeof chairSchema>;
export type UmbrellaSpec = z.infer<typeof umbrellaSchema>;
export type ChalkboardSpec = z.infer<typeof chalkboardSchema>;
export type StatueSpec = z.infer<typeof statueSchema>;
export type FlowerClusterSpec = z.infer<typeof flowerClusterSchema>;
export type TreeSpec = z.infer<typeof treeSchema>;
export type DormerSpec = z.infer<typeof dormerSchema>;
export type NoticeBoardSpec = z.infer<typeof noticeBoardSchema>;
export type SignpostSpec = z.infer<typeof signpostSchema>;
export type BicycleSpec = z.infer<typeof bicycleSchema>;
export type BalconySpec = z.infer<typeof balconySchema>;
export type IvySpec = z.infer<typeof ivySchema>;
export type SignSpec = z.infer<typeof signSchema>;
export type BridgeSpec = z.infer<typeof bridgeSchema>;
export type BoatSpec = z.infer<typeof boatSchema>;
export type ReedSpec = z.infer<typeof reedSchema>;
export type RockSpec = z.infer<typeof rockSchema>;
export type LilySpec = z.infer<typeof lilySchema>;
export type PostSpec = z.infer<typeof postSchema>;
export type BuntingString = z.infer<typeof buntingSchema>;
export type PosterSpec = z.infer<typeof posterSchema>;
export type MapTravel = NonNullable<z.infer<typeof interactableSchema>["travel"]>;
export type DockSpec = z.infer<typeof dockSchema>;
export type LighthouseSpec = z.infer<typeof lighthouseSchema>;
export type PalmSpec = z.infer<typeof palmSchema>;
export type DecorSpec = z.infer<typeof decorSchema>;
export type FishingBoatSpec = z.infer<typeof fishingBoatSchema>;
export type CreatureSpec = z.infer<typeof creatureSchema>;
export type NpcSpec = z.infer<typeof npcSchema>;
export type CollectibleSpec = z.infer<typeof collectibleSchema>;
export type MapAction = z.infer<typeof actionSchema>;
export type KingdomData = z.infer<typeof kingdomSchema>;
export type ForgottenGateSpec = z.infer<typeof forgottenGateSchema>;
export type ThroneHallSpec = z.infer<typeof throneHallSchema>;
export type ScatterSpec = z.infer<typeof scatterSchema>;
export type CoastData = MapData["coast"];
export type MapInteractable = z.infer<typeof interactableSchema>;
