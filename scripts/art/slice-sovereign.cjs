// The Fallen Sovereign's cut. Her painting is front-on: the orb arm raised at the left, the clawed arm hanging at the right, the tail curled behind, the cloak
// spread on both sides, the gown and legs one long column. She glides, so the body (collar, bodice, gown, legs) is one part. Coordinates are art pixels (256x384).
const rect = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const inPoly = (pts) => (x, y) => {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const isCrimson = (c, k) => k.hue.crimson(c[0], c[1], c[2]);
const notCrimson = (x, y, c, k) => !isCrimson(c, k);

const BODY = inPoly([[100, 68], [115, 58], [160, 58], [175, 68], [182, 90], [168, 100], [164, 128], [158, 140], [168, 170], [176, 230], [176, 290], [170, 372], [100, 372], [99, 290], [100, 230], [106, 170], [112, 140], [110, 115], [96, 95]]);
const CHAIN_X = 133;

module.exports = {
  source: "references/castle/combat/art/sovereign-px.png",
  scale: 0.0063,
  root: [132, 372],
  joints: [
    { name: "root", parent: null, at: [132, 372] },
    { name: "hips", parent: "root", at: [136, 158] },
    { name: "chest", parent: "hips", at: [137, 105] },
    { name: "neck", parent: "chest", at: [136, 84] },
    { name: "head", parent: "neck", at: [137, 74] },
    // the arm that holds the orb (at the left of the painting) and the clawed arm (at the right, the one that attacks)
    { name: "upperF", parent: "chest", at: [100, 114] },
    { name: "foreF", parent: "upperF", at: [76, 128] },
    { name: "handF", parent: "foreF", at: [62, 102] },
    { name: "upperN", parent: "chest", at: [178, 112] },
    { name: "foreN", parent: "upperN", at: [175, 150] },
    { name: "handN", parent: "foreN", at: [186, 190] },
    { name: "sword", parent: "handN", at: [186, 190] },
    // the legs are inside the gown; the joints exist for the clips, and no part hangs from them
    { name: "thighF", parent: "hips", at: [120, 165] },
    { name: "shinF", parent: "thighF", at: [118, 270] },
    { name: "footF", parent: "shinF", at: [116, 350] },
    { name: "thighN", parent: "hips", at: [150, 165] },
    { name: "shinN", parent: "thighN", at: [152, 270] },
    { name: "footN", parent: "shinN", at: [153, 350] },
    { name: "tail1", parent: "hips", at: [100, 232] },
    { name: "tail2", parent: "tail1", at: [86, 234] },
    { name: "tail3", parent: "tail2", at: [72, 232] },
    { name: "tail4", parent: "tail3", at: [58, 226] },
    { name: "tail5", parent: "tail4", at: [46, 216] },
    { name: "tail6", parent: "tail5", at: [40, 202] },
    { name: "cape1", parent: "chest", at: [133, 95] },
    { name: "cape2", parent: "cape1", at: [133, 140] },
    { name: "cape3", parent: "cape2", at: [133, 185] },
    { name: "cape4", parent: "cape3", at: [133, 230] },
    { name: "cape5", parent: "cape4", at: [133, 275] },
    { name: "cape6", parent: "cape5", at: [133, 320] },
    { name: "gown1", parent: "hips", at: [128, 168] },
    { name: "gown2", parent: "gown1", at: [128, 210] },
    { name: "gown3", parent: "gown2", at: [128, 250] },
    { name: "gown4", parent: "gown3", at: [128, 290] },
  ],
  chains: [
    { part: "capeL", joints: ["cape1", "cape2", "cape3", "cape4", "cape5", "cape6"], x: CHAIN_X },
    { part: "capeR", joints: ["cape1", "cape2", "cape3", "cape4", "cape5", "cape6"], x: CHAIN_X, shared: true },
  ],
  extra: {
    // she holds no weapon in the painting; in a strike a blade of crimson energy extends from the clawed hand along the sword joint's +x, from `start` to `tip` (units),
    // and at rest the (unseen) weapon hangs this many degrees anticlockwise from forward
    weapon: { start: 0.1, tip: 1.7, restAngle: -88 },
    orb: { joint: "handF", centre: [62, 82], radius: 22 },
  },
  parts: [
    { name: "foreN", joint: "foreN", z: 16, region: rect(166, 148, 206, 216), claim: (x, y, c, k) => notCrimson(x, y, c, k) || c[0] > 185 },
    { name: "upperN", joint: "upperN", z: 15, region: rect(158, 84, 196, 152), claim: (x, y, c, k) => notCrimson(x, y, c, k) || x < 184 },
    { name: "foreF", joint: "foreF", z: 14, region: rect(50, 98, 94, 140) },
    { name: "orb", joint: "handF", z: 13, region: rect(20, 34, 104, 108), claim: (x, y, c, k) => isCrimson(c, k) || c[0] + c[1] + c[2] > 300 },
    { name: "upperF", joint: "upperF", z: 12, region: rect(70, 86, 112, 142), claim: notCrimson },
    { name: "head", joint: "head", z: 11, region: rect(106, 2, 172, 76) },
    { name: "body", joint: "hips", z: 10, region: BODY, fill: true },
    { name: "capeR", joint: "cape1", z: 9, region: (x, y) => x >= CHAIN_X && y >= 82 && y <= 300, claim: (x, y, c, k) => isCrimson(c, k), fill: true, fillColor: [60, 14, 44] },
    { name: "capeL", joint: "cape1", z: 8, region: (x, y) => x < CHAIN_X && y >= 82 && y <= 300, claim: (x, y, c, k) => isCrimson(c, k), fill: true, fillColor: [60, 14, 44] },
    { name: "tail", joint: "tail1", z: 7, region: rect(10, 144, 106, 246), claim: notCrimson },
  ],
};
