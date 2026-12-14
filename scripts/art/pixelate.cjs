// Turns the user's concept paintings of the two fighters into clean pixel art: the alpha is thresholded to a hard mask, each 4x4 block is averaged over its opaque
// pixels, and the colours are reduced to a small palette (median cut) so the lossy-compression noise of the source disappears. Writes the result as a PNG (with a real
// alpha channel) and, with --grid, a magnified preview with a labelled coordinate grid for placing cuts and joints.
// node scripts/art/pixelate.cjs <in.webp> <out.png> [--factor 4] [--colors 56] [--grid preview.png]
const { createRequire } = require("module");
const path = require("path");
const r = createRequire(path.resolve(__dirname, "../../package.json"));
const sharp = r("sharp");

const args = process.argv.slice(2);
const [input, output] = args;
const opt = (name, def) => (args.includes(name) ? args[args.indexOf(name) + 1] : def);
const FACTOR = +opt("--factor", 4);
const COLORS = +opt("--colors", 56);
const gridOut = opt("--grid", null);

function medianCut(pixels, n) {
  // pixels: array of [r,g,b]; returns a palette of n colours
  let boxes = [pixels];
  while (boxes.length < n) {
    boxes.sort((a, b) => b.length - a.length);
    const box = boxes.shift();
    if (box.length < 2) { boxes.push(box); break; }
    let best = 0, bestRange = -1;
    for (let c = 0; c < 3; c++) {
      let lo = 255, hi = 0;
      for (const p of box) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; }
      if (hi - lo > bestRange) { bestRange = hi - lo; best = c; }
    }
    box.sort((a, b) => a[best] - b[best]);
    const mid = box.length >> 1;
    boxes.push(box.slice(0, mid), box.slice(mid));
  }
  return boxes.map((b) => {
    const s = [0, 0, 0];
    for (const p of b) for (let c = 0; c < 3; c++) s[c] += p[c];
    return s.map((v) => Math.round(v / b.length));
  });
}

(async () => {
  const { data, info } = await sharp(input).raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const w = Math.floor(W / FACTOR), h = Math.floor(H / FACTOR);
  const out = new Uint8Array(w * h * 4);
  const sample = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let rs = 0, gs = 0, bs = 0, n = 0, opaque = 0;
    for (let dy = 0; dy < FACTOR; dy++) for (let dx = 0; dx < FACTOR; dx++) {
      const i = ((y * FACTOR + dy) * W + (x * FACTOR + dx)) * 4;
      if (data[i + 3] >= 128) { rs += data[i]; gs += data[i + 1]; bs += data[i + 2]; n++; }
      opaque += data[i + 3] >= 128 ? 1 : 0;
    }
    const o = (y * w + x) * 4;
    if (opaque * 2 > FACTOR * FACTOR && n) {
      out[o] = Math.round(rs / n); out[o + 1] = Math.round(gs / n); out[o + 2] = Math.round(bs / n); out[o + 3] = 255;
      sample.push([out[o], out[o + 1], out[o + 2]]);
    }
  }
  // remove isolated opaque pixels (no opaque 4-neighbour): compression specks
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const o = (y * w + x) * 4;
    if (out[o + 3] && !out[o - 4 + 3] && !out[o + 4 + 3] && !out[o - w * 4 + 3] && !out[o + w * 4 + 3]) out[o + 3] = 0;
  }
  // a palette from a subsample, then every pixel snapped to its nearest entry
  const sub = sample.filter((_, i) => i % 3 === 0);
  const palette = medianCut(sub, COLORS);
  const nearest = (r0, g0, b0) => {
    let best = 0, bd = 1e9;
    for (let k = 0; k < palette.length; k++) {
      const p = palette[k];
      const d = (p[0] - r0) ** 2 + (p[1] - g0) ** 2 + (p[2] - b0) ** 2;
      if (d < bd) { bd = d; best = k; }
    }
    return palette[best];
  };
  for (let i = 0; i < out.length; i += 4) if (out[i + 3]) { const p = nearest(out[i], out[i + 1], out[i + 2]); out[i] = p[0]; out[i + 1] = p[1]; out[i + 2] = p[2]; }
  await sharp(Buffer.from(out), { raw: { width: w, height: h, channels: 4 } }).png().toFile(output);
  console.log(`${output}: ${w}x${h}, ${palette.length} colours`);
  if (gridOut) {
    const S = 3;
    const bg = Buffer.alloc(w * S * h * S * 3);
    for (let i = 0; i < bg.length; i += 3) { bg[i] = 0x22; bg[i + 1] = 0x24; bg[i + 2] = 0x3c; }
    const big = Buffer.from(bg);
    for (let y = 0; y < h * S; y++) for (let x = 0; x < w * S; x++) {
      const o = ((y / S | 0) * w + (x / S | 0)) * 4;
      if (out[o + 3]) { const k = (y * w * S + x) * 3; big[k] = out[o]; big[k + 1] = out[o + 1]; big[k + 2] = out[o + 2]; }
    }
    // grid lines every 20 source pixels, brighter every 100
    for (let gx = 0; gx < w; gx += 20) for (let y = 0; y < h * S; y++) { const k = (y * w * S + gx * S) * 3; const c = gx % 100 === 0 ? 255 : 120; big[k] = c; big[k + 1] = gx % 100 === 0 ? 255 : 200; big[k + 2] = 80; }
    for (let gy = 0; gy < h; gy += 20) for (let x = 0; x < w * S; x++) { const k = ((gy * S) * w * S + x) * 3; const c = gy % 100 === 0 ? 255 : 120; big[k] = c; big[k + 1] = gy % 100 === 0 ? 255 : 200; big[k + 2] = 80; }
    await sharp(big, { raw: { width: w * S, height: h * S, channels: 3 } }).png().toFile(gridOut);
  }
})();
