/**
 * Decal and sign textures. On web they are drawn with real text on a 2D
 * canvas; elsewhere (no DOM) the procedural fallbacks from proceduralMaps
 * stand in, so the labels still read as labels.
 */
import * as THREE from 'three';
import { nameplateFallback, warningLabelFallback } from './proceduralMaps';

type Canvas2D = {
  width: number;
  height: number;
  getContext: (kind: '2d') => CanvasRenderingContext2D | null;
};

function makeCanvas(width: number, height: number): Canvas2D | null {
  const doc = (globalThis as { document?: { createElement?: (tag: string) => unknown } }).document;
  if (!doc || typeof doc.createElement !== 'function') {
    return null;
  }
  try {
    const canvas = doc.createElement('canvas') as Canvas2D;
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext('2d') ? canvas : null;
  } catch {
    return null;
  }
}

function finish(tex: THREE.Texture): THREE.Texture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function fallback(data: Uint8Array, size: number): THREE.Texture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  return finish(tex);
}

const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';

/** Transparent field, model designation in dark ink. 4:1. */
export function createNameplateTexture(): THREE.Texture {
  const canvas = makeCanvas(1024, 256);
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) {
    return fallback(nameplateFallback(256), 256);
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#151515';
  ctx.textBaseline = 'alphabetic';
  // Fit the title to the plate width whatever font the platform substitutes.
  const title = 'LR Mate 200iD';
  let titlePx = 158;
  ctx.font = `bold ${titlePx}px ${FONT}`;
  const maxWidth = canvas.width - 56;
  const measured = ctx.measureText(title).width;
  if (measured > maxWidth) {
    titlePx = Math.floor((titlePx * maxWidth) / measured);
    ctx.font = `bold ${titlePx}px ${FONT}`;
  }
  ctx.fillText(title, 28, 160);
  ctx.font = `600 44px ${FONT}`;
  ctx.fillStyle = '#242424';
  ctx.fillText('PAYLOAD 7 kg   ·   REACH 717 mm   ·   6 AXES', 32, 226, maxWidth);
  return finish(new THREE.CanvasTexture(canvas as unknown as HTMLCanvasElement));
}

/** White label, red header, hazard pictogram, three lines of body text. 4:3. */
export function createWarningTexture(): THREE.Texture {
  const canvas = makeCanvas(512, 384);
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) {
    return fallback(warningLabelFallback(256), 256);
  }
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#F2F1EC';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#B9201B';
  ctx.fillRect(0, 0, w, 96);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `bold 66px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('WARNING', 118, 50);
  // Triangle pictogram in the header.
  ctx.beginPath();
  ctx.moveTo(56, 16);
  ctx.lineTo(100, 82);
  ctx.lineTo(12, 82);
  ctx.closePath();
  ctx.fillStyle = '#F2C230';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#111111';
  ctx.stroke();
  ctx.fillStyle = '#111111';
  ctx.font = `bold 44px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('!', 56, 58);
  ctx.textAlign = 'left';
  // Body text.
  ctx.fillStyle = '#161616';
  ctx.font = `bold 34px ${FONT}`;
  ctx.fillText('Robot may move without warning.', 24, 150);
  ctx.font = `30px ${FONT}`;
  ctx.fillText('Keep clear of the work envelope.', 24, 206);
  ctx.fillText('Lock out power before entering', 24, 254);
  ctx.fillText('the cell. Authorised personnel only.', 24, 298);
  ctx.fillStyle = '#6B6B6B';
  ctx.font = `22px ${FONT}`;
  ctx.fillText('ISO 10218  ·  ANSI/RIA R15.06', 24, 352);
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 8;
  ctx.strokeRect(0, 0, w, h);
  return finish(new THREE.CanvasTexture(canvas as unknown as HTMLCanvasElement));
}

let nameplate: THREE.Texture | null = null;
let warning: THREE.Texture | null = null;

export function getLabelTextures(): { nameplate: THREE.Texture; warning: THREE.Texture } {
  if (!nameplate) nameplate = createNameplateTexture();
  if (!warning) warning = createWarningTexture();
  return { nameplate, warning };
}
