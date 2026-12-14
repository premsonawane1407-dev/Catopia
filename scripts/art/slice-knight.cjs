// The Forgotten Knight's cut: which pixels of the pixelated painting (256x384) belong to which body part, and where the joints are. Coordinates are art pixels, y down.
const rect = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const notCrimson = (x, y, c, k) => !k.hue.crimson(c[0], c[1], c[2]);
const crimson = (x, y, c, k) => k.hue.crimson(c[0], c[1], c[2]);

// the sword: the blade runs from the guard to the tip (the hilt, hidden behind the hand, ends in a pommel up and to the left)
const G = [117, 226];
const TIP = [238, 345];
const POMMEL = [83, 177];
const BLADE_LEN = Math.hypot(TIP[0] - G[0], TIP[1] - G[1]);
const along = (x, y, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
  return { t, d: Math.hypot(x - (a[0] + dx * t), y - (a[1] + dy * t)) };
};
// bright or bluish pixels are blade (the legs and cloak behind it are dark or red)
const lit = (c) => c[0] + c[1] + c[2] > 285 || (c[2] - c[0] > 28 && c[2] - c[1] > 10);
const swordRegion = (x, y) => along(x, y, G, TIP).d <= 16 || along(x, y, POMMEL, G).d <= 16;
const swordClaim = (x, y, c) => {
  const blade = along(x, y, G, TIP);
  if (blade.d <= 10.5) return true;
  if (blade.d <= 16 && lit(c)) return true;
  // the guard and the handle: dark metal close to the hilt
  const hilt = along(x, y, POMMEL, G);
  return hilt.d <= 4.5 && hilt.t < 0.85;
};
const RESTDEG = Math.round(((Math.atan2(TIP[1] - G[1], TIP[0] - G[0]) * 180) / Math.PI) * 2) / 2;

module.exports = {
  source: "references/castle/combat/art/knight-px.png",
  scale: 0.0056,
  root: [138, 364],
  // joints in art pixels, each with its parent (the arm chain is the sword arm: the near arm, drawn in front)
  joints: [
    { name: "root", parent: null, at: [138, 364] },
    { name: "hips", parent: "root", at: [138, 212] },
    { name: "chest", parent: "hips", at: [140, 150] },
    { name: "neck", parent: "chest", at: [142, 112] },
    { name: "head", parent: "neck", at: [143, 80] },
    { name: "upperF", parent: "chest", at: [186, 136] },
    { name: "foreF", parent: "upperF", at: [188, 180] },
    { name: "handF", parent: "foreF", at: [190, 214] },
    { name: "upperN", parent: "chest", at: [104, 136] },
    { name: "foreN", parent: "upperN", at: [106, 178] },
    { name: "handN", parent: "foreN", at: [113, 220] },
    { name: "sword", parent: "handN", at: [113, 220] },
    { name: "thighF", parent: "hips", at: [162, 212] },
    { name: "shinF", parent: "thighF", at: [162, 276] },
    { name: "footF", parent: "shinF", at: [162, 336] },
    { name: "thighN", parent: "hips", at: [112, 212] },
    { name: "shinN", parent: "thighN", at: [112, 276] },
    { name: "footN", parent: "shinN", at: [112, 336] },
    { name: "tail1", parent: "hips", at: [128, 230] },
    { name: "tail2", parent: "tail1", at: [118, 232] },
    { name: "tail3", parent: "tail2", at: [108, 234] },
    { name: "tail4", parent: "tail3", at: [98, 236] },
    { name: "tail5", parent: "tail4", at: [88, 238] },
    { name: "cape1", parent: "chest", at: [136, 104] },
    { name: "cape2", parent: "cape1", at: [136, 150] },
    { name: "cape3", parent: "cape2", at: [136, 196] },
    { name: "cape4", parent: "cape3", at: [136, 242] },
    { name: "cape5", parent: "cape4", at: [136, 288] },
    { name: "scarf1", parent: "neck", at: [150, 108] },
    { name: "scarf2", parent: "scarf1", at: [162, 110] },
    { name: "scarf3", parent: "scarf2", at: [172, 112] },
  ],
  chains: [{ part: "cape", joints: ["cape1", "cape2", "cape3", "cape4", "cape5"], x: 130 }],
  extra: {
    // the sword: its grip, tip and pommel in art pixels, and the angle (degrees, anticlockwise from forward) its blade points at in the painting
    sword: { grip: [113, 220], guard: G, tip: TIP, pommel: POMMEL, restAngle: -RESTDEG },
  },
  // front to back by z
  parts: [
    { name: "foreN", joint: "foreN", z: 13, region: rect(90, 176, 128, 236), claim: notCrimson },
    { name: "upperN", joint: "upperN", z: 12, region: rect(84, 120, 122, 182), claim: notCrimson, fill: false },
    // the part is turned this many degrees anticlockwise about the grip so that, with the joint at rest, the blade points straight forward
    { name: "sword", joint: "sword", z: 11, region: swordRegion, claim: swordClaim, rest: RESTDEG },
    { name: "head", joint: "head", z: 10, region: rect(88, 20, 186, 77), fill: false },
    { name: "scarf", joint: "neck", z: 9, region: rect(94, 68, 178, 126), claim: crimson },
    { name: "torsoUpper", joint: "chest", z: 8, region: rect(112, 84, 200, 172), claim: (x, y, c, k) => notCrimson(x, y, c, k) || (x > 118 && x < 180), fill: true },
    { name: "torsoLower", joint: "hips", z: 7, region: (x, y) => (x >= 100 && x <= 190 && y >= 168 && y <= 236) || (x >= 124 && x <= 156 && y > 236 && y <= 262), claim: notCrimson, fill: true },
    { name: "thighN", joint: "thighN", z: 6, region: rect(86, 205, 138, 282), claim: notCrimson, fill: true },
    { name: "shinN", joint: "shinN", z: 5, region: rect(86, 282, 138, 338), claim: notCrimson, fill: true },
    { name: "footN", joint: "footN", z: 4, region: rect(80, 338, 138, 372), claim: notCrimson, fill: true },
    { name: "thighF", joint: "thighF", z: 3, region: rect(138, 205, 212, 282), claim: notCrimson, fill: true },
    { name: "shinF", joint: "shinF", z: 2, region: rect(138, 282, 212, 338), claim: notCrimson, fill: true },
    { name: "footF", joint: "footF", z: 1, region: rect(138, 338, 216, 372), claim: notCrimson, fill: true },
    // the cloak hangs behind the shoulders and torso; what it hides there is filled with more cloak, but not up behind the head or down behind the boots
    { name: "cape", joint: "cape1", z: 0, region: (x, y) => y >= 92 && y <= 290, fill: true, fillColor: [66, 20, 42] },
  ],
};
