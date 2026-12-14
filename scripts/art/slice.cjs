// Cuts a pixelated character painting into layered body parts for cut-out animation, fills what each part hid behind the parts in front of it (so a part can move
// without leaving a hole), packs them into one atlas and writes a manifest of the parts and the joints they hang from. The rig and the animation are reused from the
// game; this only prepares the art. Everything here is coordinates in the pixelated picture (256x384, y down).
//
//   node scripts/art/slice.cjs knight|sovereign [--check preview.png]
//
// Output: public/game/encounter/art/<name>.png (atlas) and features/game/encounter/sprite/art/<name>.json (manifest, imported by the game). With --check, also a contact sheet of the parts and a rebuilt picture (to compare
// against the source: with every part at rest they must reproduce it).
const { createRequire } = require("module");
const path = require("path");
const fs = require("fs");
const r = createRequire(path.resolve(__dirname, "../../package.json"));
const sharp = r("sharp");

const ROOT = path.resolve(__dirname, "../..");
const name = process.argv[2];
const checkOut = process.argv.includes("--check") ? process.argv[process.argv.indexOf("--check") + 1] : null;
const config = require(`./slice-${name}.cjs`);

// ---------------------------------------------------------------------------------------------------------------------------------------- geometry
const inRect = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const inPoly = (pts) => (x, y) => {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
/** Distance from a point to a segment, and how far along it the nearest point is (0 to 1). */
const alongSegment = (x, y, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return { t, d: Math.hypot(x - (ax + dx * t), y - (ay + dy * t)) };
};
const hue = {
  /** Crimson cloth: red clearly above green, blue not far below green. */
  crimson: (r0, g0, b0) => r0 - g0 > 30 && b0 >= g0 - 8 && r0 >= b0,
};

(async () => {
  const { data, info } = await sharp(path.join(ROOT, config.source)).raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const px = (x, y) => (y * W + x) * 4;
  const opaque = (x, y) => x >= 0 && y >= 0 && x < W && y < H && data[px(x, y) + 3] > 0;
  const color = (x, y) => [data[px(x, y)], data[px(x, y) + 1], data[px(x, y) + 2]];

  // ---- who owns each pixel: the first part (front to back) whose region and colour test it passes
  const parts = config.parts.map((p, i) => ({ ...p, index: i }));
  const byZ = [...parts].sort((a, b) => b.z - a.z);
  const owner = new Int16Array(W * H).fill(-1);
  const ctx = { hue, alongSegment };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!opaque(x, y)) continue;
    const c = color(x, y);
    for (const p of byZ) if (p.region(x, y) && (!p.claim || p.claim(x, y, c, ctx))) { owner[y * W + x] = p.index; break; }
  }
  // pixels nobody claimed take the part of the nearest claimed pixel
  let queue = [];
  for (let i = 0; i < W * H; i++) if (owner[i] >= 0) queue.push(i);
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (owner[j] < 0 && opaque(nx, ny)) { owner[j] = owner[i]; queue.push(j); }
    }
  }
  const unclaimed = (() => { let n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (opaque(x, y) && owner[y * W + x] < 0) n++; return n; })();

  // ---- each part's pixels: its own, plus (for parts that fill) the area behind the parts in front of it, copied outward from its own nearest pixels
  const layers = parts.map(() => new Uint8Array(W * H * 4));
  for (let i = 0; i < W * H; i++) if (owner[i] >= 0) {
    const L = layers[owner[i]];
    L.set(data.subarray(i * 4, i * 4 + 4), i * 4);
  }
  let filled = 0;
  for (const p of parts) {
    if (!p.fill) continue;
    const L = layers[p.index];
    if (p.fillColor) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (opaque(x, y) && p.region(x, y) && L[i + 3] === 0 && owner[y * W + x] !== p.index && parts[owner[y * W + x]].z > p.z) { L[i] = p.fillColor[0]; L[i + 1] = p.fillColor[1]; L[i + 2] = p.fillColor[2]; L[i + 3] = 255; filled++; }
      }
      continue;
    }
    const isHole = (x, y) => opaque(x, y) && p.region(x, y) && owner[y * W + x] !== p.index && parts[owner[y * W + x]].z > p.z && L[(y * W + x) * 4 + 3] === 0;
    const front = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (L[(y * W + x) * 4 + 3] > 0) front.push(y * W + x);
    for (let head = 0; head < front.length; head++) {
      const i = front[head], x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (L[j * 4 + 3] === 0 && isHole(nx, ny)) { L.set(L.subarray(i * 4, i * 4 + 4), j * 4); front.push(j); filled++; }
      }
    }
  }

  // ---- crop each layer to its bounds and pack into an atlas
  const crops = parts.map((p) => {
    const L = layers[p.index];
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (L[(y * W + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) throw new Error(`Part ${p.name} is empty`);
    return { part: p, x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1, L };
  });
  const order = [...crops].sort((a, b) => b.h - a.h);
  const ATLAS_W = 512;
  let cx = 1, cy = 1, rowH = 0;
  for (const c of order) {
    if (cx + c.w + 1 > ATLAS_W) { cx = 1; cy += rowH + 1; rowH = 0; }
    c.ax = cx; c.ay = cy; cx += c.w + 1; rowH = Math.max(rowH, c.h);
  }
  const ATLAS_H = (() => { let h = 1; for (const c of crops) h = Math.max(h, c.ay + c.h + 1); return h; })();
  const atlas = Buffer.alloc(ATLAS_W * ATLAS_H * 4);
  for (const c of crops) for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    const s = ((c.y0 + y) * W + c.x0 + x) * 4, d = ((c.ay + y) * ATLAS_W + c.ax + x) * 4;
    atlas[d] = c.L[s]; atlas[d + 1] = c.L[s + 1]; atlas[d + 2] = c.L[s + 2]; atlas[d + 3] = c.L[s + 3];
  }
  const outDir = path.join(ROOT, "public/game/encounter/art");
  const manifestDir = path.join(ROOT, "features/game/encounter/sprite/art");
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(manifestDir, { recursive: true });
  await sharp(atlas, { raw: { width: ATLAS_W, height: ATLAS_H, channels: 4 } }).png().toFile(path.join(outDir, `${name}.png`));
  // a chain of joints down the cloak (or anything else the config names) is spaced evenly down the part it carries, from its top to its bottom
  for (const chain of config.chains ?? []) {
    const c = crops.find((k) => k.part.name === chain.part);
    chain.offset = c.x0 + c.w / 2 - (chain.x ?? c.x0 + c.w / 2);
    if (chain.shared) continue;
    chain.joints.forEach((jn, i) => { const j = config.joints.find((q) => q.name === jn); j.at = [chain.x ?? c.x0 + c.w / 2, Math.round(c.y0 + (i * c.h) / chain.joints.length)]; });
  }
  const manifest = {
    name,
    source: config.source,
    size: [W, H],
    atlas: { file: `${name}.png`, size: [ATLAS_W, ATLAS_H] },
    /** World units per art pixel. */
    scale: config.scale,
    chains: (config.chains ?? []).map((c) => ({ part: c.part, joints: c.joints, offset: c.offset ?? 0 })),
    /** Where the floor is and the middle of the feet, in art pixels. */
    root: config.root,
    joints: config.joints,
    parts: crops.map((c) => ({ name: c.part.name, joint: c.part.joint, z: c.part.z, at: [c.x0, c.y0], size: [c.w, c.h], atlas: [c.ax, c.ay], ...(c.part.rest ? { rest: c.part.rest } : {}) })),
    ...(config.extra ?? {}),
  };
  fs.writeFileSync(path.join(manifestDir, `${name}.json`), JSON.stringify(manifest, null, 1));
  console.log(`${name}: ${parts.length} parts, atlas ${ATLAS_W}x${ATLAS_H}, ${filled} pixels filled behind front parts, ${unclaimed} unclaimed`);

  if (checkOut) {
    // a rebuilt picture (parts drawn back to front at rest) next to the source, and each part on its own tile, labelled by colour bands
    const S = 2;
    const sheetW = W * S * 2 + 40;
    const sheet = Buffer.alloc(sheetW * H * S * 3);
    for (let i = 0; i < sheet.length; i += 3) { sheet[i] = 0x22; sheet[i + 1] = 0x24; sheet[i + 2] = 0x3c; }
    const put = (ox, x, y, rgb) => { for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) { const k = ((y * S + dy) * sheetW + ox + x * S + dx) * 3; sheet[k] = rgb[0]; sheet[k + 1] = rgb[1]; sheet[k + 2] = rgb[2]; } };
    let differing = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (opaque(x, y)) put(0, x, y, color(x, y));
      // rebuilt: topmost part with a pixel here
      let rgb = null;
      for (const p of [...parts].sort((a, b) => a.z - b.z)) { const L = layers[p.index]; if (L[(y * W + x) * 4 + 3] > 0) rgb = [L[(y * W + x) * 4], L[(y * W + x) * 4 + 1], L[(y * W + x) * 4 + 2]]; }
      if (rgb) put(W * S + 40, x, y, rgb);
      if (!!rgb !== opaque(x, y) || (rgb && opaque(x, y) && (rgb[0] !== color(x, y)[0] || rgb[1] !== color(x, y)[1] || rgb[2] !== color(x, y)[2]))) differing++;
    }
    await sharp(sheet, { raw: { width: sheetW, height: H * S, channels: 3 } }).png().toFile(checkOut);
    // per-part map: every part in its own flat colour
    const map = Buffer.alloc(W * H * S * S * 3);
    for (let i = 0; i < map.length; i += 3) { map[i] = 0x22; map[i + 1] = 0x24; map[i + 2] = 0x3c; }
    const palette = [[230,80,80],[80,200,90],[90,120,240],[240,210,70],[200,90,220],[70,210,220],[250,150,60],[160,160,160],[120,230,170],[230,120,170],[170,200,60],[100,80,200],[220,220,220],[60,150,110]];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (owner[y * W + x] >= 0) { const c = palette[owner[y * W + x] % palette.length]; for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) { const k = ((y * S + dy) * W * S + x * S + dx) * 3; map[k] = c[0]; map[k + 1] = c[1]; map[k + 2] = c[2]; } }
    await sharp(map, { raw: { width: W * S, height: H * S, channels: 3 } }).png().toFile(checkOut.replace(/\.png$/, "-map.png"));
    console.log(`rebuilt picture differs from the source in ${differing} pixels (${((100 * differing) / (W * H)).toFixed(2)}%); parts: ${parts.map((p) => p.index + "=" + p.name).join(", ")}`);
  }
})();
