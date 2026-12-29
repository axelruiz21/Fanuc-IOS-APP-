/**
 * Pneumatic parallel gripper on the J6 flange, plus a small tool-frame gizmo
 * at the fingertips. Posed from the link_6 transform; does not solve IK.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Joints } from '../kinematics';
import { cadLinkTransform, mat4ToThreeSetArgs } from '../viewer/cadFrames';
import {
  GRIPPER,
  TOOL_FRAME,
  fittingPositions,
  gripperBodyCenterX,
  gripperFingerCenterX,
  gripperTipX,
  hoseWaypoints,
  plateBoltYZ,
} from '../viewer/armDressing';

const ALU = { color: '#B9BDC1', metalness: 0.85, roughness: 0.38, envMapIntensity: 0.6 } as const;
const ANODISED = { color: '#1C1D1F', metalness: 0.7, roughness: 0.42, envMapIntensity: 0.6 } as const;
const BRASS = { color: '#C9A24C', metalness: 0.9, roughness: 0.3, envMapIntensity: 0.8 } as const;
const HOSE = { color: '#2C6FD1', metalness: 0.05, roughness: 0.5 } as const;

function Axis({ color, rotation }: { color: string; rotation: [number, number, number] }): React.ReactElement {
  const { axisLength, axisRadius } = TOOL_FRAME;
  return (
    <group rotation={rotation}>
      <mesh position={[0, axisLength / 2, 0]}>
        <cylinderGeometry args={[axisRadius, axisRadius, axisLength, 8]} />
        <meshStandardMaterial color={color} roughness={0.5} metalness={0.1} />
      </mesh>
      <mesh position={[0, axisLength, 0]}>
        <coneGeometry args={[axisRadius * 2.4, axisRadius * 6, 10]} />
        <meshStandardMaterial color={color} roughness={0.5} metalness={0.1} />
      </mesh>
    </group>
  );
}

function Hose({ side }: { side: -1 | 1 }): React.ReactElement {
  const geometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(
      hoseWaypoints(side).map((p) => new THREE.Vector3(...p)),
      false,
      'catmullrom',
      0.5
    );
    return new THREE.TubeGeometry(curve, 24, GRIPPER.hoseRadius, 8, false);
  }, [side]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial {...HOSE} />
    </mesh>
  );
}

export function EndEffector({ joints }: { joints: Joints }): React.ReactElement {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    const group = ref.current;
    if (!group) {
      return;
    }
    group.matrixAutoUpdate = false;
    group.matrix.set(...mat4ToThreeSetArgs(cadLinkTransform(joints, 'link_6')));
    group.matrixWorldNeedsUpdate = true;
  }, [joints]);

  const { plate, body, finger, boltRadius, boltHeight, fittingRadius, fittingLength } = GRIPPER;
  const bodyX = gripperBodyCenterX();
  const fingerX = gripperFingerCenterX();
  const tipX = gripperTipX();
  const bolts = plateBoltYZ();
  const fittings = fittingPositions();
  const fingerY = finger.gap / 2 + finger.size[1] / 2;

  return (
    <group ref={ref}>
      {/* adapter plate on the flange face, axis along +x */}
      <mesh position={[plate.thickness / 2, 0, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
        <cylinderGeometry args={[plate.radius, plate.radius, plate.thickness, 32]} />
        <meshStandardMaterial {...ALU} />
      </mesh>
      {bolts.map(([y, z], i) => (
        <mesh
          key={`bolt-${i}`}
          position={[plate.thickness + boltHeight / 2, y, z]}
          rotation={[0, 0, -Math.PI / 2]}
        >
          <cylinderGeometry args={[boltRadius, boltRadius, boltHeight, 12]} />
          <meshStandardMaterial color="#2A2B2E" metalness={0.8} roughness={0.35} />
        </mesh>
      ))}
      {/* body */}
      <mesh position={[bodyX, 0, 0]} castShadow>
        <boxGeometry args={body.size} />
        <meshStandardMaterial {...ANODISED} />
      </mesh>
      {/* guide slot */}
      <mesh position={[bodyX + body.size[0] / 2 - 0.002, 0, 0]}>
        <boxGeometry args={[0.004, body.size[1] - 0.008, 0.012]} />
        <meshStandardMaterial color="#0E0E10" metalness={0.5} roughness={0.5} />
      </mesh>
      {/* fingers */}
      {[-1, 1].map((s) => (
        <group key={`finger-${s}`}>
          <mesh position={[fingerX, fingerY * s, 0]} castShadow>
            <boxGeometry args={finger.size} />
            <meshStandardMaterial {...ALU} />
          </mesh>
          {/* rubber pad on the inner face */}
          <mesh position={[fingerX + 0.006, (finger.gap / 2 - 0.0015) * s, 0]}>
            <boxGeometry args={[finger.size[0] - 0.012, 0.003, finger.size[2] - 0.004]} />
            <meshStandardMaterial color="#141414" roughness={0.85} metalness={0} />
          </mesh>
        </group>
      ))}
      {/* fittings and hoses */}
      {fittings.map((f, i) => (
        <mesh key={`fitting-${i}`} position={[f[0], f[1], f[2] + fittingLength / 2]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[fittingRadius, fittingRadius * 0.8, fittingLength, 10]} />
          <meshStandardMaterial {...BRASS} />
        </mesh>
      ))}
      <Hose side={-1} />
      <Hose side={1} />
      {/* bulkhead block the hoses run into */}
      <mesh position={[plate.thickness / 2, 0, plate.radius - 0.006]}>
        <boxGeometry args={[plate.thickness, 0.05, 0.012]} />
        <meshStandardMaterial {...ANODISED} />
      </mesh>
      {/* tool frame at the fingertips */}
      <group position={[tipX, 0, 0]}>
        <Axis color="#D94A4A" rotation={[0, 0, -Math.PI / 2]} />
        <Axis color="#3FB463" rotation={[0, 0, 0]} />
        <Axis color="#4A86D9" rotation={[Math.PI / 2, 0, 0]} />
      </group>
    </group>
  );
}
