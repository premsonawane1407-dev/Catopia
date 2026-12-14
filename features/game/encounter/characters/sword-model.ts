// The Knight's icy greatsword, modelled on its own so it can leave the hand: its origin is the centre of the grip, the blade runs along +Y, and the flat of the
// blade faces +Z. The runes along the fuller are glow, and the tip and the guard's gem are the brightest points on the whole fighter.
import { Matrix4, Vector3 } from "three";
import { ellipsoid, flat, limb, plate, spike, strut, xf, FighterParts } from "./parts";
import { KNIGHT_COLORS as C } from "./knight-model";

/**
 * Where the sword's origin (the middle of its grip) sits in the hand's frame, and how it is turned: the blade runs forward and a little down from a
 * hanging arm, the flat faces sideways, and the guard runs along the forearm. Raise the arm and the blade rises with it. The sword's own axes are X along
 * the guard, Y along the blade and Z across its flat, so the matrix's columns are those three directions as the hand sees them.
 */
export function swordSocket(): Matrix4 {
  const blade = new Vector3(0, -Math.cos((25 * Math.PI) / 180), Math.sin((25 * Math.PI) / 180));
  const flat = new Vector3(1, 0, 0);
  const guard = new Vector3().crossVectors(blade, flat);
  return new Matrix4().makeBasis(guard, blade, flat).setPosition(0, -0.055, 0.0);
}

/** How long the sword is, from the pommel to the tip, and where along it the grip, guard and tip are (all in the sword's own frame). */
export const SWORD = {
  pommel: -0.2,
  gripTop: 0.05,
  guard: 0.07,
  bladeStart: 0.09,
  tip: 1.04,
  halfWidth: 0.066,
  thickness: 0.03,
} as const;

const BLADE = "#8a98b8";
const BLADE_DARK = "#56627e";
const BLADE_EDGE = "#c7d3ea";

export function buildSwordParts(): FighterParts {
  const p = new FighterParts();
  const j = "sword";
  // grip and pommel
  p.add(j, limb(0.26, 0.022, 0.022, 8), C.leatherDark, xf([0, 0.05, 0]));
  for (let i = 0; i < 4; i++) p.add(j, limb(0.012, 0.0245, 0.0245, 8), C.bronzeDark, xf([0, 0.025 - i * 0.055, 0]));
  p.add(j, ellipsoid(0.04, 0.036, 0.04), C.bronze, xf([0, SWORD.pommel, 0]));
  p.add(j, ellipsoid(0.02, 0.02, 0.02), C.steelDark, xf([0, SWORD.pommel - 0.03, 0]));
  // crossguard with down-swept quillons
  p.add(j, plate(0.36, 0.04, 0.05, 0.012), C.steelMid, xf([0, SWORD.guard, 0]));
  p.add(j, spike(0.022, 0.1, 5), C.steelMid, xf([0.185, SWORD.guard - 0.01, 0], [0, 0, -Math.PI / 2 - 0.5]));
  p.add(j, spike(0.022, 0.1, 5), C.steelMid, xf([-0.185, SWORD.guard - 0.01, 0], [0, 0, Math.PI / 2 + 0.5]));
  p.add(j, ellipsoid(0.045, 0.05, 0.04), C.bronze, xf([0, SWORD.guard + 0.005, 0]));
  p.light(j, ellipsoid(0.022, 0.026, 0.02), C.ice, xf([0, SWORD.guard + 0.005, 0.03]));
  // the blade: a long tapering outline, a darker fuller and bright edges
  const w = SWORD.halfWidth;
  p.add(j, flat([[-w, SWORD.bladeStart], [w, SWORD.bladeStart], [w * 0.92, 0.78], [0, SWORD.tip], [-w * 0.92, 0.78]], SWORD.thickness, 0.004), BLADE);
  p.add(j, flat([[-0.02, SWORD.bladeStart + 0.02], [0.02, SWORD.bladeStart + 0.02], [0.016, 0.82], [-0.016, 0.82]], SWORD.thickness + 0.012, 0.002), BLADE_DARK);
  p.add(j, strut([w * 0.97, SWORD.bladeStart + 0.01, 0], [w * 0.88, 0.79, 0], 0.006, 0.004), BLADE_EDGE);
  p.add(j, strut([-w * 0.97, SWORD.bladeStart + 0.01, 0], [-w * 0.88, 0.79, 0], 0.006, 0.004), BLADE_EDGE);
  p.add(j, strut([w * 0.88, 0.79, 0], [0, SWORD.tip, 0], 0.004, 0.002), BLADE_EDGE);
  p.add(j, strut([-w * 0.88, 0.79, 0], [0, SWORD.tip, 0], 0.004, 0.002), BLADE_EDGE);
  // runes along the fuller (glow), each a little different
  const runeAt = [0.19, 0.29, 0.39, 0.5, 0.6, 0.7, 0.8];
  runeAt.forEach((y, i) => {
    const wide = 0.016 + (i % 3) * 0.004;
    p.light(j, flat([[-wide, y], [wide, y], [wide * 0.4, y + 0.05 + (i % 2) * 0.012], [-wide * 0.4, y + 0.04]], 0.002, 0), C.ice, xf([0, 0, SWORD.thickness / 2 + 0.008]));
    p.light(j, flat([[-wide, y], [wide, y], [wide * 0.4, y + 0.05 + (i % 2) * 0.012], [-wide * 0.4, y + 0.04]], 0.002, 0), C.ice, xf([0, 0, -SWORD.thickness / 2 - 0.008]));
  });
  p.light(j, spike(0.012, 0.06, 4), C.iceLight, xf([0, SWORD.tip - 0.05, 0]));
  return p;
}
