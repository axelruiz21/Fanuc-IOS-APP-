import { Platform } from 'react-native';
import * as THREE from 'three';
import {
  CONCRETE_TILE_METERS,
  blockWallAlbedo,
  blockWallNormal,
  brushedMetalRoughness,
  concreteAlbedo,
  concreteNormal,
  concreteRoughness,
  corrugationNormal,
  hazardStripes,
  paintNormal,
  paintRoughness,
  safetyTapeAlbedo,
  wireMeshAlpha,
} from './proceduralMaps';
import { FLOOR_SIZE } from './cellLayout';

const IS_WEB = Platform.OS === 'web';
/** Native generates on the UI thread at first mount; keep it to half resolution. */
const FLOOR_PX = IS_WEB ? 1024 : 512;
const PAINT_PX = 256;
const WALL_PX = 512;
const DECK_PX = 256;
const TAPE_PX = 512;
const STRIPE_PX = 128;
const MESH_PX = 16;

export type StudioMaps = {
  floorAlbedo: THREE.DataTexture;
  floorRoughness: THREE.DataTexture;
  floorNormal: THREE.DataTexture;
  tape: THREE.DataTexture;
  paintNormal: THREE.DataTexture;
  paintRoughness: THREE.DataTexture;
  metalRoughness: THREE.DataTexture;
  wallAlbedo: THREE.DataTexture;
  wallNormal: THREE.DataTexture;
  deckNormal: THREE.DataTexture;
  hazard: THREE.DataTexture;
  fenceMesh: THREE.DataTexture;
};

function dataTexture(data: Uint8Array, size: number, srgb: boolean): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.needsUpdate = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

/** Centre the 8 m concrete repeat on the robot base across the visible slab. */
function fitFloor(tex: THREE.Texture): void {
  const repeat = FLOOR_SIZE / CONCRETE_TILE_METERS;
  tex.repeat.set(repeat, repeat);
  tex.offset.set(0.5 - repeat / 2, 0.5 - repeat / 2);
}

let cache: StudioMaps | null = null;

export function getStudioMaps(): StudioMaps {
  if (!cache) {
    cache = {
      floorAlbedo: dataTexture(concreteAlbedo(FLOOR_PX), FLOOR_PX, true),
      floorRoughness: dataTexture(concreteRoughness(FLOOR_PX), FLOOR_PX, false),
      floorNormal: dataTexture(concreteNormal(FLOOR_PX), FLOOR_PX, false),
      tape: dataTexture(safetyTapeAlbedo(TAPE_PX), TAPE_PX, true),
      paintNormal: dataTexture(paintNormal(PAINT_PX), PAINT_PX, false),
      paintRoughness: dataTexture(paintRoughness(PAINT_PX), PAINT_PX, false),
      metalRoughness: dataTexture(brushedMetalRoughness(PAINT_PX), PAINT_PX, false),
      wallAlbedo: dataTexture(blockWallAlbedo(WALL_PX), WALL_PX, true),
      wallNormal: dataTexture(blockWallNormal(WALL_PX), WALL_PX, false),
      deckNormal: dataTexture(corrugationNormal(DECK_PX), DECK_PX, false),
      hazard: dataTexture(hazardStripes(STRIPE_PX), STRIPE_PX, true),
      fenceMesh: dataTexture(wireMeshAlpha(MESH_PX, 3), MESH_PX, false),
    };
    fitFloor(cache.floorAlbedo);
    fitFloor(cache.floorRoughness);
    fitFloor(cache.floorNormal);
    // Tape strips set repeat along their length in WorkCell.
    cache.paintNormal.repeat.set(4, 4);
    cache.paintRoughness.repeat.set(4, 4);
    cache.metalRoughness.repeat.set(6, 6);
    // Walls and deck clone these per surface and set their own repeat.
  }
  return cache;
}

/** A texture sharing `source` with its own repeat (for walls of different sizes). */
export function repeated(source: THREE.Texture, x: number, y: number): THREE.Texture {
  const tex = source.clone();
  tex.repeat.set(x, y);
  tex.needsUpdate = true;
  return tex;
}
