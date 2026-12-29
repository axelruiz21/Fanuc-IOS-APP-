import {
  CONCRETE_TILES,
  blockWallAlbedo,
  blockWallNormal,
  brushedMetalRoughness,
  concreteAlbedo,
  concreteNormal,
  concreteRoughness,
  corrugationNormal,
  hazardStripes,
  nameplateFallback,
  paintNormal,
  paintRoughness,
  pixelIndex,
  safetyTapeAlbedo,
  warningLabelFallback,
  wireMeshAlpha,
} from '../app/viewer/proceduralMaps';

function luma(data: Uint8Array, size: number, x: number, y: number): number {
  const i = pixelIndex(size, x, y);
  return (data[i] * 3 + data[i + 1] * 4 + data[i + 2]) / 8;
}

function distinctRgb(data: Uint8Array, stopAt = 8): number {
  const seen = new Set<string>();
  for (let i = 0; i < data.length; i += 4) {
    seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
    if (seen.size > stopAt) break;
  }
  return seen.size;
}

function channelRange(data: Uint8Array, channel = 0): number {
  let min = 255;
  let max = 0;
  for (let i = channel; i < data.length; i += 4) {
    min = Math.min(min, data[i]);
    max = Math.max(max, data[i]);
  }
  return max - min;
}

describe('procedural work-cell maps', () => {
  const SIZE = 64;

  it('emits RGBA buffers of size*size*4', () => {
    for (const gen of [
      concreteAlbedo,
      concreteRoughness,
      concreteNormal,
      safetyTapeAlbedo,
      paintNormal,
      paintRoughness,
      brushedMetalRoughness,
      blockWallAlbedo,
      blockWallNormal,
      corrugationNormal,
      hazardStripes,
      nameplateFallback,
      warningLabelFallback,
    ]) {
      expect(gen(SIZE).length).toBe(SIZE * SIZE * 4);
    }
  });

  it('cuts saw joints darker than the concrete field', () => {
    const albedo = concreteAlbedo(SIZE);
    const tile = SIZE / CONCRETE_TILES;
    const groutX = tile;
    const fieldX = Math.floor(tile / 2);
    const y = Math.floor(tile / 2);
    expect(luma(albedo, SIZE, groutX, y)).toBeLessThan(luma(albedo, SIZE, fieldX, y));
  });

  it('keeps the concrete a mid grey, not the old near-black, and opaque', () => {
    const albedo = concreteAlbedo(SIZE);
    let sum = 0;
    for (let i = 0; i < albedo.length; i += 4) {
      sum += albedo[i];
      expect(albedo[i + 3]).toBe(255);
    }
    const mean = sum / (SIZE * SIZE);
    expect(mean).toBeGreaterThan(70);
    expect(mean).toBeLessThan(130);
  });

  it('no longer bakes the safety tape into the tiling concrete', () => {
    const albedo = concreteAlbedo(SIZE);
    for (let i = 0; i < albedo.length; i += 4) {
      // Yellow would be r >> b.
      expect(albedo[i] - albedo[i + 2]).toBeLessThan(40);
    }
  });

  it('makes the tape yellow in the middle and chipped only at the edges', () => {
    const size = 128;
    const tape = safetyTapeAlbedo(size);
    let midOpaque = 0;
    let edgeTransparent = 0;
    for (let x = 0; x < size; x += 1) {
      const mid = pixelIndex(size, x, size / 2);
      expect(tape[mid]).toBeGreaterThan(120);
      expect(tape[mid + 2]).toBeLessThan(tape[mid]);
      if (tape[mid + 3] === 255) midOpaque += 1;
      if (tape[pixelIndex(size, x, 1) + 3] === 0) edgeTransparent += 1;
    }
    expect(midOpaque).toBe(size);
    expect(edgeTransparent).toBeGreaterThan(0);
  });

  it('does not emit flat tangent-space normal maps', () => {
    expect(distinctRgb(paintNormal(SIZE))).toBeGreaterThan(8);
    expect(distinctRgb(concreteNormal(SIZE))).toBeGreaterThan(8);
    expect(distinctRgb(blockWallNormal(SIZE))).toBeGreaterThan(8);
    expect(distinctRgb(corrugationNormal(SIZE))).toBeGreaterThan(4);
  });

  it('adds a scratch layer that changes the paint normal map', () => {
    const withScratch = paintNormal(SIZE, { scratches: true });
    const without = paintNormal(SIZE, { scratches: false });
    expect(Buffer.from(withScratch).equals(Buffer.from(without))).toBe(false);
  });

  it('spreads paint roughness instead of a flat 0.30', () => {
    expect(channelRange(paintRoughness(SIZE))).toBeGreaterThanOrEqual(40);
  });

  it('varies floor roughness and keeps it in the sealed-concrete band', () => {
    const data = concreteRoughness(SIZE);
    expect(channelRange(data)).toBeGreaterThan(30);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i];
    const mean = sum / (SIZE * SIZE) / 255;
    expect(mean).toBeGreaterThan(0.5);
    expect(mean).toBeLessThan(0.85);
  });

  it('does not emit a single gray for brushed metal', () => {
    expect(distinctRgb(brushedMetalRoughness(SIZE), 4)).toBeGreaterThan(4);
  });

  it('lays block walls in running bond with darker mortar', () => {
    const size = 128;
    const wall = blockWallAlbedo(size);
    // Course boundary at v = 1/8 is mortar on every column.
    const mortarY = Math.floor((1 / 8) * size);
    const faceY = Math.floor((1 / 16) * size);
    const x = Math.floor(size * 0.3);
    expect(luma(wall, size, x, mortarY)).toBeLessThan(luma(wall, size, x, faceY));
    // Light painted block, not the old near-black shell.
    expect(luma(wall, size, x, faceY)).toBeGreaterThan(120);
  });

  it('alternates yellow and black in the hazard stripes', () => {
    const data = hazardStripes(SIZE);
    let yellow = 0;
    let black = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 200 && data[i + 2] < 60) yellow += 1;
      else if (data[i] < 40) black += 1;
    }
    expect(yellow + black).toBe(SIZE * SIZE);
    expect(yellow).toBeGreaterThan(SIZE * SIZE * 0.4);
    expect(black).toBeGreaterThan(SIZE * SIZE * 0.4);
  });

  it('draws label fallbacks with ink on a readable field', () => {
    const plate = nameplateFallback(SIZE);
    let ink = 0;
    for (let i = 3; i < plate.length; i += 4) if (plate[i] === 255) ink += 1;
    expect(ink).toBeGreaterThan(SIZE * SIZE * 0.1);
    expect(ink).toBeLessThan(SIZE * SIZE * 0.6);
    const warn = warningLabelFallback(SIZE);
    // Red header band at the top rows.
    const top = pixelIndex(SIZE, SIZE / 2, SIZE - 2);
    expect(warn[top]).toBeGreaterThan(150);
    expect(warn[top + 1]).toBeLessThan(80);
    // Pale body.
    const body = pixelIndex(SIZE, Math.floor(SIZE * 0.95), Math.floor(SIZE * 0.5));
    expect(warn[body]).toBeGreaterThan(200);
  });
});

describe('wire mesh alpha', () => {
  it('is a cutout: fully opaque wires on a fully transparent field', () => {
    const size = 16;
    const data = wireMeshAlpha(size, 2);
    expect(data.length).toBe(size * size * 4);
    const alphas = new Set<number>();
    for (let i = 3; i < data.length; i += 4) {
      alphas.add(data[i]);
    }
    expect(alphas).toEqual(new Set([0, 255]));
    expect(data[3]).toBe(255);
    expect(data[((size / 2) * size + size / 2) * 4 + 3]).toBe(0);
  });
});
