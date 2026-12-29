/**
 * Label decals projected onto a CAD link in its local frame. Rendered as
 * children of the link mesh so they follow the joint pose for free.
 */
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import type { CadLinkId } from '../viewer/cadFrames';
import { ARM_DECALS } from '../viewer/armDressing';
import { getLabelTextures } from '../viewer/labelTextures';

export function LinkDecals({
  id,
  geometry,
}: {
  id: CadLinkId;
  geometry: THREE.BufferGeometry;
}): React.ReactElement | null {
  const decals = useMemo(() => {
    const specs = ARM_DECALS.filter((d) => d.link === id);
    if (specs.length === 0) {
      return [];
    }
    // Identity probe: DecalGeometry bakes mesh.matrixWorld into the result,
    // so an unposed probe yields link-local geometry.
    const probe = new THREE.Mesh(geometry);
    probe.updateMatrixWorld(true);
    return specs.map((spec) => ({
      kind: spec.kind,
      geometry: new DecalGeometry(
        probe,
        new THREE.Vector3(...spec.position),
        new THREE.Euler(...spec.rotation),
        new THREE.Vector3(...spec.size)
      ),
    }));
  }, [geometry, id]);

  useEffect(() => () => decals.forEach((d) => d.geometry.dispose()), [decals]);

  if (decals.length === 0) {
    return null;
  }
  const textures = getLabelTextures();
  return (
    <>
      {decals.map((d, i) => (
        <mesh key={`${id}-decal-${i}`} geometry={d.geometry} renderOrder={2}>
          <meshStandardMaterial
            map={d.kind === 'nameplate' ? textures.nameplate : textures.warning}
            transparent
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-4}
            polygonOffsetUnits={-4}
            roughness={0.55}
            metalness={0}
            envMapIntensity={0.4}
          />
        </mesh>
      ))}
    </>
  );
}
