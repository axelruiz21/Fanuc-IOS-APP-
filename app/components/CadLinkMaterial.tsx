import React from 'react';
import { Platform } from 'react-native';
import * as THREE from 'three';
import type { CadLinkId } from '../viewer/cadFrames';
import { CAD_LINK_COLORS } from '../viewer/cadFrames';
import { getStudioMaps } from '../viewer/studioMaps';

const IS_WEB = Platform.OS === 'web';
/** Orange-peel strength; the scratch layer lives in the map itself. */
const PAINT_NORMAL_SCALE = new THREE.Vector2(0.3, 0.3);
/** Web has the HDR; native has the dimmer baked factory map. */
const PAINT_ENV = IS_WEB ? 0.9 : 1.05;
const METAL_ENV = IS_WEB ? 0.95 : 1.1;

/**
 * FANUC powder coat: a dielectric base whose roughness comes from the wear
 * map (≈0.22–0.55), under a glossier clearcoat than the first pass — the real
 * finish is a high-gloss coat, and it reads as paint rather than plastic once
 * the environment it reflects is a lit bay instead of a black void.
 */
function PowderCoat({ color }: { color: string }): React.ReactElement {
  const maps = getStudioMaps();
  return (
    <meshPhysicalMaterial
      color={color}
      roughnessMap={maps.paintRoughness}
      normalMap={maps.paintNormal}
      normalScale={PAINT_NORMAL_SCALE}
      metalness={0}
      roughness={1.0}
      envMapIntensity={PAINT_ENV}
      clearcoat={0.7}
      clearcoatRoughness={0.22}
      ior={1.46}
      specularIntensity={0.8}
    />
  );
}

export function CadLinkMaterial({ id }: { id: CadLinkId }): React.ReactElement {
  const color = CAD_LINK_COLORS[id];
  const maps = getStudioMaps();

  if (id === 'link_6') {
    // Machined flange: dark steel.
    return (
      <meshPhysicalMaterial
        color={color}
        roughnessMap={maps.metalRoughness}
        metalness={0.9}
        roughness={0.85}
        envMapIntensity={METAL_ENV}
      />
    );
  }

  // The 200iD is yellow down to the base casting; only the flange is bare metal.
  return <PowderCoat color={color} />;
}
