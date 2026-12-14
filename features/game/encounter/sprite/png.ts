// A minimal PNG writer (node only): turns RGBA pixels into a file, optionally scaled up with hard pixels. The tests and the dev scripts use it to dump contact
// sheets of sprites so they can be looked at; the game itself never imports it.
import { deflateSync } from "node:zlib";

const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc(out.subarray(4, 8 + data.length)));
  return out;
}

/** RGBA pixels (w x h) scaled up `scale` times with hard edges over a background colour, encoded as a PNG. */
export function encodePng(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number, scale = 1, background = 0x14142a): Uint8Array {
  const W = w * scale;
  const H = h * scale;
  const raw = new Uint8Array((W * 3 + 1) * H);
  const bg = [(background >> 16) & 255, (background >> 8) & 255, background & 255];
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0;
    for (let x = 0; x < W; x++) {
      const i = (Math.floor(y / scale) * w + Math.floor(x / scale)) * 4;
      const a = rgba[i + 3] / 255;
      const o = y * (W * 3 + 1) + 1 + x * 3;
      for (let c = 0; c < 3; c++) raw[o + c] = Math.round(rgba[i + c] * a + bg[c] * (1 - a));
    }
  }
  const header = new Uint8Array(13);
  const hv = new DataView(header.buffer);
  hv.setUint32(0, W);
  hv.setUint32(4, H);
  header[8] = 8;
  header[9] = 2;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Lays several same-sized RGBA pictures out in a grid (`cols` across) as one picture. */
export function contactSheet(pictures: readonly (Uint8ClampedArray | Uint8Array)[], w: number, h: number, cols: number): { data: Uint8ClampedArray; w: number; h: number } {
  const rows = Math.ceil(pictures.length / cols);
  const W = w * cols;
  const H = h * rows;
  const data = new Uint8ClampedArray(W * H * 4);
  pictures.forEach((p, k) => {
    const ox = (k % cols) * w;
    const oy = Math.floor(k / cols) * h;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) data[((oy + y) * W + ox + x) * 4 + c] = p[(y * w + x) * 4 + c];
  });
  return { data, w: W, h: H };
}
