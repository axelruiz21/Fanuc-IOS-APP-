/** Deterministic RGBA maps for the work cell. No THREE, no WebGL. */

/** Saw-cut control joints: the 8 m floor tile carries 4 slabs per side (2 m joints). */
export const CONCRETE_TILES = 4;
/** World metres one repeat of the concrete maps covers. */
export const CONCRETE_TILE_METERS = 8;
/** Block wall: 400 × 200 mm units; one repeat is 4 blocks × 8 courses = 1.6 m square. */
export const BLOCK_REPEAT_METERS = 1.6;
export const BLOCKS_PER_ROW = 4;
export const COURSES_PER_REPEAT = 8;

export function pixelIndex(size: number, x: number, y: number): number {
  return (y * size + x) * 4;
}

function u32(n: number): number {
  return n >>> 0;
}

function hash2(x: number, y: number, seed: number): number {
  let n = u32(x * 374761393 + y * 668265263 + seed * 1274126177);
  n = u32((n ^ (n >>> 13)) * 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}

function rand01(x: number, y: number, seed: number): number {
  return hash2(x, y, seed) / 4294967295;
}

function fade(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const sx = fade(x - x0);
  const sy = fade(y - y0);
  const a = rand01(x0, y0, seed);
  const b = rand01(x0 + 1, y0, seed);
  const c = rand01(x0, y0 + 1, seed);
  const d = rand01(x0 + 1, y0 + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x: number, y: number, seed: number, octaves = 5): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i += 1) {
    v += amp * valueNoise(x * freq, y * freq, seed + i * 19);
    amp *= 0.5;
    freq *= 2;
  }
  return v;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

function alloc(size: number): Uint8Array {
  return new Uint8Array(size * size * 4);
}

function writeGray(data: Uint8Array, i: number, c: number): void {
  const b = clampByte(c);
  data[i] = b;
  data[i + 1] = b;
  data[i + 2] = b;
  data[i + 3] = 255;
}

function writeNormal(data: Uint8Array, i: number, nx: number, ny: number, nz: number): void {
  const len = Math.hypot(nx, ny, nz) || 1;
  data[i] = clampByte(((nx / len) * 0.5 + 0.5) * 255);
  data[i + 1] = clampByte(((ny / len) * 0.5 + 0.5) * 255);
  data[i + 2] = clampByte(((nz / len) * 0.5 + 0.5) * 255);
  data[i + 3] = 255;
}

/** Normal map from a height field h(u,v) in UV space, central differences. */
function heightToNormal(size: number, height: (u: number, v: number) => number, strength: number): Uint8Array {
  const data = alloc(size);
  const eps = 1 / size;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const nx = (height(u - eps, v) - height(u + eps, v)) * strength;
      const ny = (height(u, v - eps) - height(u, v + eps)) * strength;
      writeNormal(data, pixelIndex(size, x, y), nx, ny, 1);
    }
  }
  return data;
}

/* ------------------------------------------------------------------------ */
/* Concrete floor                                                            */
/* ------------------------------------------------------------------------ */

/** Distance (in UV) to the nearest saw-cut joint line on either axis. */
function jointDistance(t: number): number {
  const f = (t * CONCRETE_TILES) % 1;
  return Math.min(f, 1 - f) / CONCRETE_TILES;
}

/** Joint half-width in UV: ~10 mm groove on an 8 m repeat. */
const JOINT_HALF_UV = 0.005 / CONCRETE_TILE_METERS;

function onJoint(u: number, v: number): boolean {
  return jointDistance(u) < JOINT_HALF_UV || jointDistance(v) < JOINT_HALF_UV;
}

/** Oil drip under the controller cabinet (texture centred on the robot base). */
const OIL_STAIN = { u: 0.385, v: 0.628, r: 0.032 };

function oilStain(u: number, v: number): number {
  const d = Math.hypot(u - OIL_STAIN.u, (v - OIL_STAIN.v) * 0.8);
  const edge = OIL_STAIN.r * (0.75 + fbm(u * 60, v * 60, 5) * 0.5);
  return 1 - smoothstep(edge * 0.55, edge, d);
}

/** Foot-traffic / maintenance wear ring around the pedestal. */
function wearRing(u: number, v: number): number {
  const d = Math.hypot(u - 0.5, v - 0.5);
  const band = smoothstep(0.045, 0.07, d) * (1 - smoothstep(0.1, 0.14, d));
  return band * (0.4 + fbm(u * 30, v * 30, 23) * 0.6);
}

/** Forklift / cart scuffs running in from the open (+z, low v) side. */
function scuffs(u: number, v: number): number {
  const streak = valueNoise(u * 170, v * 11, 311);
  const gate = smoothstep(0.78, 0.9, streak) * (1 - smoothstep(0.25, 0.45, v));
  return gate;
}

/**
 * Sealed grey concrete: fbm field, fine aggregate speckle, darker saw-cut
 * joints, a worn ring around the pad, cart scuffs toward the open side and an
 * oil stain under the cabinet. Safety tape is separate geometry (see
 * `safetyTapeAlbedo`), so this map tiles.
 */
export function concreteAlbedo(size: number): Uint8Array {
  const data = alloc(size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const field = fbm(u * 9, v * 9, 11);
      const patch = fbm(u * 2.6, v * 2.6, 29);
      const speckle = valueNoise(u * 190, v * 190, 47) - 0.5;
      let base = 74 + field * 26 + (patch - 0.5) * 16 + speckle * 7;
      // Trowel marks: broad low-contrast arcs.
      base += (valueNoise(u * 5 + v * 2, v * 5, 71) - 0.5) * 8;
      base -= scuffs(u, v) * 22;
      base -= wearRing(u, v) * 14;
      const oil = oilStain(u, v);
      base = base * (1 - oil * 0.5);
      if (onJoint(u, v)) {
        base *= 0.55;
      }
      const i = pixelIndex(size, x, y);
      data[i] = clampByte(base);
      data[i + 1] = clampByte(base * 0.985);
      data[i + 2] = clampByte(base * 0.95);
      data[i + 3] = 255;
    }
  }
  return data;
}

export function concreteRoughness(size: number): Uint8Array {
  const data = alloc(size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      let rough = 0.58 + fbm(u * 14, v * 14, 41) * 0.22;
      rough += scuffs(u, v) * 0.1;
      rough += wearRing(u, v) * 0.08;
      rough = rough * (1 - oilStain(u, v) * 0.55);
      if (onJoint(u, v)) {
        rough = Math.min(1, rough + 0.18);
      }
      writeGray(data, pixelIndex(size, x, y), clamp01(rough) * 255);
    }
  }
  return data;
}

/** Floor height: micro texture, aggregate pits, and the saw-cut grooves. */
export function concreteNormal(size: number): Uint8Array {
  const height = (u: number, v: number): number => {
    let h = fbm(u * 40, v * 40, 63) * 0.35;
    const pit = valueNoise(u * 210, v * 210, 97);
    if (pit < 0.08) {
      h -= (0.08 - pit) * 4;
    }
    const groove = Math.min(jointDistance(u), jointDistance(v));
    h -= (1 - smoothstep(JOINT_HALF_UV, JOINT_HALF_UV * 2.5, groove)) * 2.2;
    return h;
  };
  return heightToNormal(size, height, 1.1);
}

/**
 * Worn floor tape strip. u runs along the strip, v across it. RGB is the tape
 * colour; alpha drops where the tape is chipped (edges first) so the concrete
 * shows through.
 */
export function safetyTapeAlbedo(size: number): Uint8Array {
  const data = alloc(size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const n = fbm(u * 24, v * 6, 13);
      const scuff = smoothstep(0.66, 0.8, fbm(u * 40, v * 10, 17));
      const edge = Math.min(v, 1 - v); // 0 at the strip edges
      const chip = smoothstep(0.55, 0.8, fbm(u * 90, v * 12, 19)) * (1 - smoothstep(0.08, 0.3, edge));
      let r = 222 + n * 16;
      let g = 176 + n * 12;
      let b = 30 + n * 10;
      // Scuffed tape goes grey-brown.
      r = r * (1 - scuff * 0.35) + 90 * scuff * 0.35;
      g = g * (1 - scuff * 0.35) + 86 * scuff * 0.35;
      b = b * (1 - scuff * 0.35) + 80 * scuff * 0.35;
      const i = pixelIndex(size, x, y);
      data[i] = clampByte(r);
      data[i + 1] = clampByte(g);
      data[i + 2] = clampByte(b);
      data[i + 3] = chip > 0.5 ? 0 : 255;
    }
  }
  return data;
}

/* ------------------------------------------------------------------------ */
/* Robot paint and metal                                                     */
/* ------------------------------------------------------------------------ */

export type PaintNormalOptions = { scratches?: boolean };

export function paintNormal(size: number, opts: PaintNormalOptions = {}): Uint8Array {
  const scratches = opts.scratches !== false;
  const height = (uu: number, vv: number): number => {
    let h = fbm(uu * 28, vv * 28, 63);
    if (scratches) {
      const streak = valueNoise(uu * 72, vv * 9, 201);
      h += Math.max(0, streak - 0.84) * 1.8;
    }
    return h;
  };
  return heightToNormal(size, height, 1.6);
}

export function paintRoughness(size: number): Uint8Array {
  const data = alloc(size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const speckle = fbm(u * 18, v * 18, 77);
      const wear = fbm(u * 5.5, v * 5.5, 91);
      writeGray(data, pixelIndex(size, x, y), (0.22 + speckle * 0.18 + wear * 0.15) * 255);
    }
  }
  return data;
}

export function brushedMetalRoughness(size: number): Uint8Array {
  const data = alloc(size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const stroke = valueNoise(u * 4, v * 90, 101);
      const blotch = fbm(u * 5, v * 5, 131);
      const fingerprint = blotch > 0.62 ? 0.2 : 0;
      writeGray(data, pixelIndex(size, x, y), (0.22 + stroke * 0.35 + fingerprint) * 255);
    }
  }
  return data;
}

/* ------------------------------------------------------------------------ */
/* Bay: block walls, ceiling deck, hazard stripes                            */
/* ------------------------------------------------------------------------ */

/** Running-bond mortar mask: 1 on mortar, 0 on the block face. */
function mortar(u: number, v: number): number {
  const course = Math.floor(v * COURSES_PER_REPEAT);
  const shift = course % 2 === 0 ? 0 : 0.5;
  const bu = ((u * BLOCKS_PER_ROW + shift) % 1 + 1) % 1;
  const bv = (v * COURSES_PER_REPEAT) % 1;
  const m = 0.045; // mortar as a fraction of the block
  const near = Math.min(bu, 1 - bu) < m * 0.5 || Math.min(bv, 1 - bv) < m;
  return near ? 1 : 0;
}

function blockId(u: number, v: number): [number, number] {
  const course = Math.floor(v * COURSES_PER_REPEAT);
  const shift = course % 2 === 0 ? 0 : 0.5;
  return [Math.floor(u * BLOCKS_PER_ROW + shift), course];
}

/** Painted concrete block: light warm grey, per-block tint, darker mortar. */
export function blockWallAlbedo(size: number): Uint8Array {
  const data = alloc(size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const [bx, by] = blockId(u, v);
      const tint = (rand01(bx, by, 3) - 0.5) * 14;
      const grain = (fbm(u * 60, v * 60, 7) - 0.5) * 12;
      let base = 150 + tint + grain;
      if (mortar(u, v) > 0) {
        base = 118 + grain * 0.5;
      }
      const i = pixelIndex(size, x, y);
      data[i] = clampByte(base);
      data[i + 1] = clampByte(base * 0.985);
      data[i + 2] = clampByte(base * 0.955);
      data[i + 3] = 255;
    }
  }
  return data;
}

export function blockWallNormal(size: number): Uint8Array {
  const height = (u: number, v: number): number =>
    (mortar(u, v) > 0 ? -1.4 : 0) + fbm(u * 70, v * 70, 9) * 0.25;
  return heightToNormal(size, height, 1.2);
}

/** Trapezoidal steel deck corrugation along u; 6 ribs per repeat. */
export function corrugationNormal(size: number): Uint8Array {
  const ribs = 6;
  const height = (u: number): number => {
    const t = (u * ribs) % 1;
    // flat top 0..0.35, slope 0.35..0.5, flat bottom 0.5..0.85, slope 0.85..1
    if (t < 0.35) return 1;
    if (t < 0.5) return 1 - (t - 0.35) / 0.15;
    if (t < 0.85) return 0;
    return (t - 0.85) / 0.15;
  };
  return heightToNormal(size, (u) => height(u) * 1.6, 1.0);
}

/** 45° yellow/black hazard stripes, 4 pairs per repeat. */
export function hazardStripes(size: number): Uint8Array {
  const data = alloc(size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const stripe = ((u + v) * 4) % 1 < 0.5;
      const i = pixelIndex(size, x, y);
      if (stripe) {
        data[i] = 226;
        data[i + 1] = 178;
        data[i + 2] = 32;
      } else {
        data[i] = 24;
        data[i + 1] = 24;
        data[i + 2] = 24;
      }
      data[i + 3] = 255;
    }
  }
  return data;
}

/* ------------------------------------------------------------------------ */
/* Labels (no-font fallbacks; web draws real text on a canvas instead)       */
/* ------------------------------------------------------------------------ */

/**
 * Nameplate fallback: transparent field with dark "text" bars — one tall
 * title bar and two short lines — so the decal still reads as a label on
 * native where there is no 2D canvas. Row 0 is the bottom of the label.
 */
export function nameplateFallback(size: number): Uint8Array {
  const data = alloc(size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const title = v > 0.5 && v < 0.84 && u > 0.06 && u < 0.94;
      const line1 = v > 0.3 && v < 0.4 && u > 0.06 && u < 0.7;
      const line2 = v > 0.14 && v < 0.24 && u > 0.06 && u < 0.5;
      // Break the title into "letters".
      const gap = title && ((u * 26) % 1) < 0.16;
      const ink = (title && !gap) || line1 || line2;
      const i = pixelIndex(size, x, y);
      data[i] = 28;
      data[i + 1] = 28;
      data[i + 2] = 28;
      data[i + 3] = ink ? 255 : 0;
    }
  }
  return data;
}

/**
 * Warning label fallback: white field, red header band, black triangle with
 * an exclamation bar, two body "text" lines. Row 0 is the bottom.
 */
export function warningLabelFallback(size: number): Uint8Array {
  const data = alloc(size);
  const inTriangle = (u: number, v: number): boolean => {
    // apex at (0.22, 0.62), base from (0.08, 0.3) to (0.36, 0.3)
    const bx = 0.22;
    const halfBase = 0.14;
    const top = 0.62;
    const bottom = 0.3;
    if (v < bottom || v > top) return false;
    const t = (v - bottom) / (top - bottom);
    return Math.abs(u - bx) <= halfBase * (1 - t);
  };
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      let r = 240;
      let g = 240;
      let b = 236;
      if (v > 0.74) {
        r = 190;
        g = 32;
        b = 28;
      } else if (inTriangle(u, v)) {
        const bang = Math.abs(u - 0.22) < 0.025 && v > 0.36 && v < 0.55;
        const dot = Math.abs(u - 0.22) < 0.025 && v > 0.31 && v < 0.345;
        const inner = inTriangle(u, v - 0.04) && Math.abs(u - 0.22) < 0.14 * (1 - (v - 0.3) / 0.32) - 0.03;
        if (inner && !bang && !dot) {
          r = 232;
          g = 190;
          b = 40;
        } else {
          r = 20;
          g = 20;
          b = 20;
        }
      } else if (u > 0.42 && u < 0.92) {
        const line = (v > 0.5 && v < 0.6) || (v > 0.36 && v < 0.44) || (v > 0.22 && v < 0.3);
        if (line) {
          r = 30;
          g = 30;
          b = 30;
        }
      }
      // border
      if (u < 0.02 || u > 0.98 || v < 0.02 || v > 0.98) {
        r = 20;
        g = 20;
        b = 20;
      }
      const i = pixelIndex(size, x, y);
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  return data;
}

/**
 * Cutout alpha for welded wire mesh: one opaque cross per tile on a transparent
 * field. Kept for low-end fallbacks; the cell now instances real wire geometry.
 */
export function wireMeshAlpha(size: number, lineWidth = 2): Uint8Array {
  const data = alloc(size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const onWire = x < lineWidth || y < lineWidth;
      const i = pixelIndex(size, x, y);
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = onWire ? 255 : 0;
    }
  }
  return data;
}
