/**
 * Visible factory bay and cell dressing. World Y-up. Does not pose the arm
 * or solve IK. Layout numbers live in viewer/cellLayout.ts (headless, tested).
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Platform } from 'react-native';
import { ContactShadows, MeshReflectorMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { getStudioMaps, repeated } from '../viewer/studioMaps';
import { getLabelTextures } from '../viewer/labelTextures';
import { BLOCK_REPEAT_METERS } from '../viewer/proceduralMaps';
import {
  BASE_CONNECTOR,
  BEAM_LENGTH,
  BEAM_SECTION,
  BEAM_Y,
  BOLLARDS,
  BOLLARD_HEIGHT,
  BOLLARD_RADIUS,
  CABINET,
  CABLE_RADIUS,
  CEILING_Y,
  CONDUIT_RADIUS,
  CONDUIT_Y,
  DADO_HEIGHT,
  ELECTRICAL_PANEL,
  ESTOP,
  FENCE_FRAME,
  FENCE_HEIGHT,
  FENCE_PANEL_BOTTOM,
  FENCE_POST_SIZE,
  FENCE_WIRE_RADIUS,
  FIXTURE_X,
  FIXTURE_Y,
  FLOOR_SIZE,
  OVERHEAD_Z,
  PENDANT,
  STACK_LIGHT,
  TABLE_PARTS,
  TABLE_PART_HEIGHT,
  TABLE_PART_RADIUS,
  TABLE_TOP_Y,
  TOTE,
  WALL_HEIGHT,
  WALL_LENGTH,
  WALL_OFFSET,
  WALL_THICKNESS,
  cableWaypoints,
  fenceLayout,
  fenceWires,
  tapeStrips,
  warningSigns,
  type Sign,
  type Vec3,
} from '../viewer/cellLayout';
import { theme } from '../theme';

const IS_WEB = Platform.OS === 'web';

/** Guarding yellow (Troax / Axelent posts), a touch less saturated than the robot. */
const SAFETY_YELLOW = '#D4A017';
const GUARD_BLACK = '#1C1C1C';
const STEEL_DARK = '#2A2B2E';
const BAY_FOG = '#1C1D1C';
// Machined slugs: satin aluminium, kept below bloom threshold.
const ALU = { color: '#B9BDC1', metalness: 0.85, roughness: 0.4, envMapIntensity: 0.55 } as const;
const POWDER_GREY = { color: '#2E3033', metalness: 0.55, roughness: 0.42, envMapIntensity: 0.8 } as const;

/* ------------------------------------------------------------------------ */
/* Bay: floor, tape, walls, ceiling, services                                */
/* ------------------------------------------------------------------------ */

function BayShell(): React.ReactElement {
  return (
    <mesh position={[0, 2.4, 0]}>
      <boxGeometry args={[14, 8, 14]} />
      <meshStandardMaterial color="#1D1E1D" side={THREE.BackSide} roughness={1} metalness={0} envMapIntensity={0.15} />
    </mesh>
  );
}

/**
 * Sealed concrete on web: blurred planar reflection modulated by the
 * roughness map and broken up by the slab normal map, so the fixtures smear
 * across the floor the way they do on a real shop slab. Native keeps a plain
 * PBR floor (no second scene render).
 */
function FactoryFloor(): React.ReactElement {
  const maps = getStudioMaps();
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
      <planeGeometry args={[FLOOR_SIZE, FLOOR_SIZE]} />
      {IS_WEB ? (
        <MeshReflectorMaterial
          map={maps.floorAlbedo}
          roughnessMap={maps.floorRoughness}
          normalMap={maps.floorNormal}
          normalScale={new THREE.Vector2(0.55, 0.55)}
          roughness={1}
          metalness={0.1}
          envMapIntensity={0.6}
          mirror={0.26}
          mixBlur={1.4}
          mixStrength={1.25}
          mixContrast={1.05}
          blur={[640, 220]}
          resolution={768}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.6}
          depthScale={1.2}
          depthToBlurRatioBias={0.3}
        />
      ) : (
        <meshStandardMaterial
          map={maps.floorAlbedo}
          roughnessMap={maps.floorRoughness}
          normalMap={maps.floorNormal}
          normalScale={new THREE.Vector2(0.55, 0.55)}
          roughness={1}
          metalness={0.14}
          envMapIntensity={0.6}
        />
      )}
    </mesh>
  );
}

/** Worn 80 mm floor tape as geometry, so the concrete under it tiles freely. */
function SafetyTape(): React.ReactElement {
  const maps = getStudioMaps();
  const strips = useMemo(tapeStrips, []);
  const textures = useMemo(
    () => strips.map((s) => repeated(maps.tape, s.length / 0.5, 1)),
    [maps, strips]
  );
  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures]);
  return (
    <>
      {strips.map((s, i) => (
        <mesh
          key={`tape-${i}`}
          position={s.center}
          rotation={[-Math.PI / 2, 0, s.rotationY]}
          receiveShadow
        >
          <planeGeometry args={[s.length, s.width]} />
          <meshStandardMaterial
            map={textures[i]}
            transparent
            alphaTest={0.5}
            roughness={0.42}
            metalness={0}
            envMapIntensity={0.7}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>
      ))}
    </>
  );
}

function BlockWall({
  position,
  size,
  faceNormal,
}: {
  position: Vec3;
  size: Vec3;
  /** Unit vector pointing into the bay; the dado sits on that face. */
  faceNormal: Vec3;
}): React.ReactElement {
  const maps = getStudioMaps();
  const length = Math.max(size[0], size[2]);
  const albedo = useMemo(
    () => repeated(maps.wallAlbedo, length / BLOCK_REPEAT_METERS, size[1] / BLOCK_REPEAT_METERS),
    [maps, length, size]
  );
  const normal = useMemo(
    () => repeated(maps.wallNormal, length / BLOCK_REPEAT_METERS, size[1] / BLOCK_REPEAT_METERS),
    [maps, length, size]
  );
  const dadoAlbedo = useMemo(
    () => repeated(maps.wallAlbedo, length / BLOCK_REPEAT_METERS, DADO_HEIGHT / BLOCK_REPEAT_METERS),
    [maps, length]
  );
  useEffect(
    () => () => {
      albedo.dispose();
      normal.dispose();
      dadoAlbedo.dispose();
    },
    [albedo, normal, dadoAlbedo]
  );
  const inward = 0.006;
  const dadoPos: Vec3 = [
    position[0] + faceNormal[0] * (size[0] / 2 + inward),
    DADO_HEIGHT / 2,
    position[2] + faceNormal[2] * (size[2] / 2 + inward),
  ];
  const dadoSize: Vec3 = faceNormal[0] !== 0 ? [0.012, DADO_HEIGHT, size[2]] : [size[0], DADO_HEIGHT, 0.012];
  const curbSize: Vec3 = faceNormal[0] !== 0 ? [0.04, 0.12, size[2]] : [size[0], 0.12, 0.04];
  const curbPos: Vec3 = [
    position[0] + faceNormal[0] * (size[0] / 2 + 0.02),
    0.06,
    position[2] + faceNormal[2] * (size[2] / 2 + 0.02),
  ];
  return (
    <group>
      <mesh position={position} receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial
          map={albedo}
          normalMap={normal}
          normalScale={new THREE.Vector2(0.5, 0.5)}
          roughness={0.86}
          metalness={0}
          envMapIntensity={0.35}
        />
      </mesh>
      {/* Darker painted dado: same blocks, tinted. */}
      <mesh position={dadoPos} receiveShadow>
        <boxGeometry args={dadoSize} />
        <meshStandardMaterial map={dadoAlbedo} color="#767874" roughness={0.8} metalness={0} envMapIntensity={0.3} />
      </mesh>
      <mesh position={curbPos} receiveShadow>
        <boxGeometry args={curbSize} />
        <meshStandardMaterial color="#2B2B2B" roughness={0.9} metalness={0} />
      </mesh>
    </group>
  );
}

function CeilingDeck(): React.ReactElement {
  const maps = getStudioMaps();
  const normal = useMemo(() => repeated(maps.deckNormal, FLOOR_SIZE / 0.9, FLOOR_SIZE / 0.9), [maps]);
  useEffect(() => () => normal.dispose(), [normal]);
  return (
    <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, CEILING_Y, 0]}>
      <planeGeometry args={[FLOOR_SIZE, FLOOR_SIZE]} />
      <meshStandardMaterial
        color="#2F3236"
        normalMap={normal}
        normalScale={new THREE.Vector2(0.8, 0.8)}
        roughness={0.7}
        metalness={0.45}
        envMapIntensity={0.3}
      />
    </mesh>
  );
}

/** Conduit run along the back wall with a drop to the distribution panel. */
function Services(): React.ReactElement {
  const { warning } = getLabelTextures();
  const wallFace = -WALL_OFFSET + WALL_THICKNESS / 2;
  const conduitZ = wallFace + 0.05;
  const panel = ELECTRICAL_PANEL;
  const dropTop = CONDUIT_Y;
  const dropBottom = panel.position[1] + panel.size[1] / 2;
  const steel = { color: '#8E9094', metalness: 0.65, roughness: 0.42, envMapIntensity: 0.6 } as const;
  return (
    <group>
      <mesh position={[0, CONDUIT_Y, conduitZ]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[CONDUIT_RADIUS, CONDUIT_RADIUS, WALL_LENGTH, 12]} />
        <meshStandardMaterial {...steel} />
      </mesh>
      <mesh position={[panel.position[0], (dropTop + dropBottom) / 2, conduitZ]} castShadow>
        <cylinderGeometry args={[CONDUIT_RADIUS, CONDUIT_RADIUS, dropTop - dropBottom, 12]} />
        <meshStandardMaterial {...steel} />
      </mesh>
      {/* saddle clips */}
      {[-2.2, -1.1, 0, 1.1, 2.2].map((x) => (
        <mesh key={`clip-${x}`} position={[x, CONDUIT_Y, conduitZ - 0.012]}>
          <boxGeometry args={[0.03, 0.06, 0.03]} />
          <meshStandardMaterial color="#5C5E60" metalness={0.6} roughness={0.5} />
        </mesh>
      ))}
      <group position={panel.position}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={panel.size} />
          <meshStandardMaterial color="#B5B7B3" metalness={0.35} roughness={0.5} envMapIntensity={0.6} />
        </mesh>
        {/* door seam and handle */}
        <mesh position={[0, 0, panel.size[2] / 2 + 0.001]}>
          <boxGeometry args={[panel.size[0] - 0.05, panel.size[1] - 0.05, 0.002]} />
          <meshStandardMaterial color="#A9ABA7" metalness={0.35} roughness={0.48} />
        </mesh>
        <mesh position={[panel.size[0] / 2 - 0.06, 0, panel.size[2] / 2 + 0.012]}>
          <boxGeometry args={[0.02, 0.12, 0.02]} />
          <meshStandardMaterial color="#232323" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[-0.08, 0.1, panel.size[2] / 2 + 0.003]}>
          <planeGeometry args={[0.12, 0.09]} />
          <meshStandardMaterial map={warning} roughness={0.5} metalness={0} />
        </mesh>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------------ */
/* Overhead                                                                  */
/* ------------------------------------------------------------------------ */

function Fixture({ position }: { position: [number, number, number] }): React.ReactElement {
  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[1.35, 0.04, 0.16]} />
        <meshStandardMaterial color="#1A1A1A" metalness={0.7} roughness={0.38} />
      </mesh>
      <mesh position={[0, -0.03, 0]}>
        <boxGeometry args={[1.28, 0.015, 0.1]} />
        <meshStandardMaterial
          color="#FFF6E4"
          emissive="#FFF1D2"
          emissiveIntensity={3.4}
          roughness={0.35}
          metalness={0}
        />
      </mesh>
      {[-0.55, 0.55].map((x) => (
        <mesh key={`rod-${x}`} position={[x, (BEAM_Y - FIXTURE_Y) / 2, 0]}>
          <cylinderGeometry args={[0.006, 0.006, BEAM_Y - FIXTURE_Y, 8]} />
          <meshStandardMaterial color="#1A1A1A" metalness={0.7} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

function Overhead(): React.ReactElement {
  return (
    <>
      {OVERHEAD_Z.map((z, i) => (
        <group key={`overhead-${z}`}>
          <mesh position={[0, BEAM_Y, z]} receiveShadow>
            <boxGeometry args={[BEAM_LENGTH, BEAM_SECTION, BEAM_SECTION]} />
            <meshStandardMaterial color={STEEL_DARK} metalness={0.6} roughness={0.5} envMapIntensity={0.6} />
          </mesh>
          <Fixture position={[FIXTURE_X[i] ?? 0, FIXTURE_Y, z]} />
        </group>
      ))}
    </>
  );
}

/* ------------------------------------------------------------------------ */
/* Work surfaces                                                             */
/* ------------------------------------------------------------------------ */

function Table(): React.ReactElement {
  return (
    <group position={[0.58, 0, 0.22]}>
      <mesh position={[0, TABLE_TOP_Y, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.46, 0.04, 0.32]} />
        <meshStandardMaterial color="#4A4E52" metalness={0.72} roughness={0.38} envMapIntensity={0.9} />
      </mesh>
      {/* apron under the top */}
      <mesh position={[0, TABLE_TOP_Y - 0.045, 0]} castShadow>
        <boxGeometry args={[0.42, 0.05, 0.28]} />
        <meshStandardMaterial color="#2C2C2C" metalness={0.55} roughness={0.45} />
      </mesh>
      {[
        [-0.2, 0.17, -0.13],
        [0.2, 0.17, -0.13],
        [-0.2, 0.17, 0.13],
        [0.2, 0.17, 0.13],
      ].map((p) => (
        <mesh key={p.join(',')} position={p as [number, number, number]} castShadow>
          <boxGeometry args={[0.028, 0.34, 0.028]} />
          <meshStandardMaterial color="#2C2C2C" metalness={0.55} roughness={0.45} />
        </mesh>
      ))}
      <mesh position={[0.04, TABLE_TOP_Y + 0.045, -0.02]} castShadow receiveShadow>
        <boxGeometry args={[0.07, 0.05, 0.07]} />
        <meshPhysicalMaterial {...ALU} />
      </mesh>
      {TABLE_PARTS.map((p) => (
        <mesh key={p.join(',')} position={p} castShadow receiveShadow>
          <cylinderGeometry args={[TABLE_PART_RADIUS, TABLE_PART_RADIUS, TABLE_PART_HEIGHT, 24]} />
          <meshPhysicalMaterial {...ALU} />
        </mesh>
      ))}
    </group>
  );
}

function Pedestal(): React.ReactElement {
  return (
    <group>
      <mesh position={[0, 0.01, 0]} receiveShadow castShadow>
        <boxGeometry args={[0.5, 0.02, 0.5]} />
        <meshStandardMaterial color="#2F3236" metalness={0.82} roughness={0.32} envMapIntensity={1} />
      </mesh>
      {(
        [
          [-0.2, 0.024, -0.2],
          [0.2, 0.024, -0.2],
          [-0.2, 0.024, 0.2],
          [0.2, 0.024, 0.2],
        ] as Array<[number, number, number]>
      ).map((p) => (
        <mesh key={p.join(',')} position={p} castShadow>
          <cylinderGeometry args={[0.012, 0.012, 0.01, 12]} />
          <meshStandardMaterial color="#1A1A1A" metalness={0.7} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

/** Open-top blue parts tote with two slugs inside. */
function Tote(): React.ReactElement {
  const [w, h, d] = TOTE.size;
  const t = TOTE.wall;
  const plastic = { color: '#2E5283', roughness: 0.55, metalness: 0.02, envMapIntensity: 0.5 } as const;
  return (
    <group position={TOTE.position}>
      <mesh position={[0, t / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[w, t, d]} />
        <meshStandardMaterial {...plastic} />
      </mesh>
      {[
        { p: [0, h / 2, -d / 2 + t / 2] as Vec3, s: [w, h, t] as Vec3 },
        { p: [0, h / 2, d / 2 - t / 2] as Vec3, s: [w, h, t] as Vec3 },
        { p: [-w / 2 + t / 2, h / 2, 0] as Vec3, s: [t, h, d] as Vec3 },
        { p: [w / 2 - t / 2, h / 2, 0] as Vec3, s: [t, h, d] as Vec3 },
      ].map(({ p, s }, i) => (
        <mesh key={`tote-wall-${i}`} position={p} castShadow receiveShadow>
          <boxGeometry args={s} />
          <meshStandardMaterial {...plastic} />
        </mesh>
      ))}
      {/* lip */}
      <mesh position={[0, h, 0]}>
        <boxGeometry args={[w + 0.02, 0.012, d + 0.02]} />
        <meshStandardMaterial {...plastic} />
      </mesh>
      {[-0.09, 0.07].map((x, i) => (
        <mesh key={`tote-part-${i}`} position={[x, t + TABLE_PART_HEIGHT / 2, i === 0 ? 0.04 : -0.05]} castShadow>
          <cylinderGeometry args={[TABLE_PART_RADIUS, TABLE_PART_RADIUS, TABLE_PART_HEIGHT, 20]} />
          <meshPhysicalMaterial {...ALU} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------------ */
/* Guarding                                                                  */
/* ------------------------------------------------------------------------ */

/** One welded-wire panel: 25 mm frame plus instanced 4 mm wires. */
function MeshPanel({ length, height }: { length: number; height: number }): React.ReactElement {
  const wires = useMemo(() => fenceWires(length, height), [length, height]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const inst = ref.current;
    if (!inst) {
      return;
    }
    const dummy = new THREE.Object3D();
    wires.forEach((w, i) => {
      dummy.position.set(w.x, w.y, 0);
      dummy.rotation.set(0, 0, w.vertical ? 0 : Math.PI / 2);
      dummy.scale.set(1, w.length, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
  }, [wires]);
  const f = FENCE_FRAME;
  return (
    <group>
      <instancedMesh ref={ref} args={[undefined, undefined, wires.length]} frustumCulled={false}>
        <cylinderGeometry args={[FENCE_WIRE_RADIUS, FENCE_WIRE_RADIUS, 1, 6]} />
        <meshStandardMaterial color={GUARD_BLACK} metalness={0.6} roughness={0.5} />
      </instancedMesh>
      {[
        { p: [0, height / 2 - f / 2, 0] as Vec3, s: [length, f, f] as Vec3 },
        { p: [0, -height / 2 + f / 2, 0] as Vec3, s: [length, f, f] as Vec3 },
        { p: [-length / 2 + f / 2, 0, 0] as Vec3, s: [f, height, f] as Vec3 },
        { p: [length / 2 - f / 2, 0, 0] as Vec3, s: [f, height, f] as Vec3 },
      ].map(({ p, s }, i) => (
        <mesh key={`frame-${i}`} position={p} castShadow>
          <boxGeometry args={s} />
          <meshStandardMaterial color={GUARD_BLACK} metalness={0.6} roughness={0.48} />
        </mesh>
      ))}
    </group>
  );
}

function Fence(): React.ReactElement {
  const { posts, panels } = useMemo(fenceLayout, []);
  const panelHeight = FENCE_HEIGHT - FENCE_PANEL_BOTTOM;
  return (
    <group>
      {posts.map((p, i) => (
        <group key={`post-${i}`} position={[p[0], 0, p[2]]}>
          <mesh position={[0, FENCE_HEIGHT / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[FENCE_POST_SIZE, FENCE_HEIGHT, FENCE_POST_SIZE]} />
            <meshStandardMaterial color={SAFETY_YELLOW} roughness={0.48} metalness={0.12} envMapIntensity={0.6} />
          </mesh>
          <mesh position={[0, FENCE_HEIGHT + 0.006, 0]}>
            <boxGeometry args={[FENCE_POST_SIZE + 0.006, 0.012, FENCE_POST_SIZE + 0.006]} />
            <meshStandardMaterial color={GUARD_BLACK} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.004, 0]} receiveShadow>
            <boxGeometry args={[0.12, 0.008, 0.12]} />
            <meshStandardMaterial color="#3A3A3A" metalness={0.6} roughness={0.5} />
          </mesh>
        </group>
      ))}
      {panels.map((panel, i) => (
        <group key={`panel-${i}`} position={panel.center} rotation={[0, panel.rotationY, 0]}>
          <MeshPanel length={panel.length} height={panelHeight} />
        </group>
      ))}
    </group>
  );
}

function EStopStation(): React.ReactElement {
  const { position, size, buttonRadius } = ESTOP;
  return (
    <group position={position}>
      <mesh castShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial color="#E3B71C" roughness={0.45} metalness={0.05} />
      </mesh>
      <mesh position={[0, 0.012, size[2] / 2 + 0.002]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[buttonRadius + 0.007, buttonRadius + 0.007, 0.004, 24]} />
        <meshStandardMaterial color="#1A1A1A" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.012, size[2] / 2 + 0.011]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[buttonRadius, buttonRadius + 0.004, 0.016, 24]} />
        <meshStandardMaterial color="#C8201C" roughness={0.35} metalness={0.05} />
      </mesh>
      <mesh position={[0, -0.032, size[2] / 2 + 0.001]}>
        <planeGeometry args={[0.06, 0.016]} />
        <meshStandardMaterial color="#F0EFE9" roughness={0.6} />
      </mesh>
    </group>
  );
}

function WarningSign({ sign }: { sign: Sign }): React.ReactElement {
  const { warning } = getLabelTextures();
  return (
    <group position={sign.center} rotation={[0, sign.rotationY, 0]}>
      <mesh>
        <planeGeometry args={sign.size} />
        <meshStandardMaterial map={warning} roughness={0.5} metalness={0} />
      </mesh>
      <mesh position={[0, 0, -0.003]}>
        <boxGeometry args={[sign.size[0] + 0.01, sign.size[1] + 0.01, 0.004]} />
        <meshStandardMaterial color="#D8D8D4" metalness={0.5} roughness={0.5} />
      </mesh>
    </group>
  );
}

function WarningSigns(): React.ReactElement {
  const signs = useMemo(warningSigns, []);
  return (
    <>
      {signs.map((sign, i) => (
        <WarningSign key={`sign-${i}`} sign={sign} />
      ))}
    </>
  );
}

function Bollard({ position }: { position: [number, number, number] }): React.ReactElement {
  const maps = getStudioMaps();
  const stripes = useMemo(() => repeated(maps.hazard, 3, 1), [maps]);
  useEffect(() => () => stripes.dispose(), [stripes]);
  return (
    <group position={position}>
      <mesh position={[0, BOLLARD_HEIGHT / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[BOLLARD_RADIUS, BOLLARD_RADIUS, BOLLARD_HEIGHT, 24]} />
        <meshStandardMaterial color={SAFETY_YELLOW} roughness={0.5} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.58, 0]}>
        <cylinderGeometry args={[BOLLARD_RADIUS + 0.002, BOLLARD_RADIUS + 0.002, 0.14, 24]} />
        <meshStandardMaterial map={stripes} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[BOLLARD_RADIUS + 0.002, BOLLARD_RADIUS + 0.002, 0.08, 24]} />
        <meshStandardMaterial color={GUARD_BLACK} roughness={0.55} />
      </mesh>
      <mesh position={[0, BOLLARD_HEIGHT, 0]} castShadow>
        <sphereGeometry args={[BOLLARD_RADIUS, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={SAFETY_YELLOW} roughness={0.5} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.006, 0]} receiveShadow>
        <cylinderGeometry args={[BOLLARD_RADIUS + 0.05, BOLLARD_RADIUS + 0.05, 0.012, 24]} />
        <meshStandardMaterial color="#3A3A3A" metalness={0.6} roughness={0.5} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------------ */
/* Controller                                                                */
/* ------------------------------------------------------------------------ */

function StackLight({ top }: { top: number }): React.ReactElement {
  const { offset, poleHeight, poleRadius, segmentHeight, radius } = STACK_LIGHT;
  const tiers = [
    { color: '#2FBF5A', emissive: '#3DFF78', intensity: 2.2 },
    { color: '#B8841C', emissive: '#FFB22E', intensity: 0.12 },
    { color: '#8F1E1A', emissive: '#FF3A30', intensity: 0.1 },
  ];
  const base = top + poleHeight;
  return (
    <group position={[offset[0], 0, offset[2]]}>
      <mesh position={[0, top + poleHeight / 2, 0]} castShadow>
        <cylinderGeometry args={[poleRadius, poleRadius, poleHeight, 10]} />
        <meshStandardMaterial color="#1E1E1E" metalness={0.6} roughness={0.45} />
      </mesh>
      <mesh position={[0, top + 0.006, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 0.012, 16]} />
        <meshStandardMaterial color="#1E1E1E" metalness={0.6} roughness={0.45} />
      </mesh>
      {tiers.map((t, i) => (
        <mesh key={`tier-${i}`} position={[0, base + segmentHeight * (i + 0.5), 0]} castShadow>
          <cylinderGeometry args={[radius, radius, segmentHeight - 0.004, 20]} />
          <meshPhysicalMaterial
            color={t.color}
            emissive={t.emissive}
            emissiveIntensity={t.intensity}
            roughness={0.25}
            metalness={0}
            transmission={0}
            clearcoat={0.6}
          />
        </mesh>
      ))}
      <mesh position={[0, base + segmentHeight * tiers.length + 0.006, 0]}>
        <cylinderGeometry args={[radius + 0.002, radius + 0.002, 0.012, 20]} />
        <meshStandardMaterial color="#1E1E1E" metalness={0.6} roughness={0.45} />
      </mesh>
    </group>
  );
}

/** Teach pendant on its hook on the cabinet door, coiled cord down to a gland. */
function Pendant({ doorZ }: { doorZ: number }): React.ReactElement {
  const { size, offset, screen, estopRadius, coilTurns, coilRadius } = PENDANT;
  const z = doorZ + size[2] / 2 + 0.004;
  const keysRef = useRef<THREE.InstancedMesh>(null);
  const keyCols = 6;
  const keyRows = 4;
  useLayoutEffect(() => {
    const inst = keysRef.current;
    if (!inst) {
      return;
    }
    const dummy = new THREE.Object3D();
    let i = 0;
    for (let r = 0; r < keyRows; r += 1) {
      for (let c = 0; c < keyCols; c += 1) {
        dummy.position.set(-0.06 + c * 0.024, -0.05 - r * 0.022, size[2] / 2 + 0.0015);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        i += 1;
      }
    }
    inst.instanceMatrix.needsUpdate = true;
  }, [size]);

  const cord = useMemo(() => {
    const start = new THREE.Vector3(offset[0] - 0.06, offset[1] - size[1] / 2, z);
    const end = new THREE.Vector3(-0.17, 0.14, doorZ + 0.02);
    const axis = end.clone().sub(start);
    const length = axis.length();
    axis.normalize();
    const side = new THREE.Vector3(0, 0, 1).cross(axis).normalize();
    const up = axis.clone().cross(side).normalize();
    const pts: THREE.Vector3[] = [];
    const samples = coilTurns * 12;
    for (let i = 0; i <= samples; i += 1) {
      const t = i / samples;
      const a = t * coilTurns * Math.PI * 2;
      // slack: sag the axis a little in the middle
      const sag = Math.sin(t * Math.PI) * 0.05;
      const p = start
        .clone()
        .addScaledVector(axis, t * length)
        .addScaledVector(side, Math.cos(a) * coilRadius)
        .addScaledVector(up, Math.sin(a) * coilRadius - sag);
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
    return new THREE.TubeGeometry(curve, samples * 2, 0.0035, 8, false);
  }, [offset, size, z, doorZ, coilTurns, coilRadius]);
  useEffect(() => () => cord.dispose(), [cord]);

  return (
    <group>
      <group position={[offset[0], offset[1], z]}>
        <mesh castShadow>
          <boxGeometry args={size} />
          <meshStandardMaterial color="#2C2E31" roughness={0.55} metalness={0.1} />
        </mesh>
        {/* bezel + screen */}
        <mesh position={[0, 0.045, size[2] / 2 + 0.001]}>
          <boxGeometry args={[screen[0] + 0.012, screen[1] + 0.012, 0.002]} />
          <meshStandardMaterial color="#1A1B1D" roughness={0.4} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0.045, size[2] / 2 + 0.0025]}>
          <planeGeometry args={screen} />
          <meshStandardMaterial color="#0B1E2B" emissive="#1E5E7A" emissiveIntensity={0.9} roughness={0.3} />
        </mesh>
        <instancedMesh ref={keysRef} args={[undefined, undefined, keyCols * keyRows]}>
          <boxGeometry args={[0.016, 0.014, 0.003]} />
          <meshStandardMaterial color="#5B5E63" roughness={0.6} />
        </instancedMesh>
        {/* E-stop at the top right */}
        <mesh position={[size[0] / 2 - 0.035, size[1] / 2 - 0.03, size[2] / 2]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[estopRadius + 0.006, estopRadius + 0.006, 0.004, 20]} />
          <meshStandardMaterial color="#E0B61A" roughness={0.5} />
        </mesh>
        <mesh
          position={[size[0] / 2 - 0.035, size[1] / 2 - 0.03, size[2] / 2 + 0.008]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <cylinderGeometry args={[estopRadius, estopRadius + 0.003, 0.014, 20]} />
          <meshStandardMaterial color="#C8201C" roughness={0.35} />
        </mesh>
        {/* hook bracket */}
        <mesh position={[0, size[1] / 2 + 0.012, -size[2] / 2 - 0.004]}>
          <boxGeometry args={[0.06, 0.03, 0.012]} />
          <meshStandardMaterial color="#2A2A2A" metalness={0.6} roughness={0.5} />
        </mesh>
      </group>
      <mesh geometry={cord} castShadow>
        <meshStandardMaterial color="#1E1E1E" roughness={0.6} metalness={0.05} />
      </mesh>
      {/* cable gland on the door */}
      <mesh position={[-0.17, 0.14, doorZ + 0.012]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.02, 12]} />
        <meshStandardMaterial color="#2A2A2A" metalness={0.6} roughness={0.5} />
      </mesh>
    </group>
  );
}

function Cabinet(): React.ReactElement {
  const { position, size, rotationY } = CABINET;
  const leds = ['#3DCF6E', theme.accent, theme.accent];
  const doorZ = size[2] / 2 + 0.012;
  return (
    <group position={[position[0], 0, position[2]]} rotation={[0, rotationY, 0]}>
      <mesh position={[0, size[1] / 2 + 0.02, 0]} castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial {...POWDER_GREY} />
      </mesh>
      <mesh position={[0, size[1] / 2 + 0.02, size[2] / 2 + 0.006]} castShadow>
        <boxGeometry args={[size[0] - 0.06, size[1] - 0.12, 0.012]} />
        <meshStandardMaterial color="#393C40" metalness={0.5} roughness={0.38} envMapIntensity={0.8} />
      </mesh>
      {/* door handle and vent slots */}
      <mesh position={[size[0] / 2 - 0.07, size[1] / 2 + 0.02, doorZ + 0.01]}>
        <boxGeometry args={[0.016, 0.14, 0.016]} />
        <meshStandardMaterial color="#1E1E1E" metalness={0.6} roughness={0.4} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={`vent-${i}`} position={[-0.1, 0.18 + i * 0.022, doorZ + 0.001]}>
          <boxGeometry args={[0.16, 0.006, 0.002]} />
          <meshStandardMaterial color="#17181A" roughness={0.7} />
        </mesh>
      ))}
      {leds.map((c, i) => (
        <mesh
          key={`led-${i}`}
          position={[-size[0] / 2 + 0.07 + i * 0.04, size[1] - 0.07, size[2] / 2 + 0.014]}
        >
          <boxGeometry args={[0.014, 0.014, 0.004]} />
          <meshStandardMaterial color={c} emissive={c} emissiveIntensity={2.4} roughness={0.3} />
        </mesh>
      ))}
      {/* mode selector */}
      <mesh position={[size[0] / 2 - 0.09, size[1] - 0.07, size[2] / 2 + 0.014]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.014, 0.014, 0.008, 16]} />
        <meshStandardMaterial color="#9A9CA0" metalness={0.7} roughness={0.35} />
      </mesh>
      {[
        [-0.2, -0.17],
        [0.2, -0.17],
        [-0.2, 0.17],
        [0.2, 0.17],
      ].map(([x, z]) => (
        <mesh key={`foot-${x},${z}`} position={[x, 0.01, z]}>
          <cylinderGeometry args={[0.02, 0.02, 0.02, 12]} />
          <meshStandardMaterial color="#1A1A1A" metalness={0.6} roughness={0.5} />
        </mesh>
      ))}
      <StackLight top={size[1] + 0.02} />
      <Pendant doorZ={doorZ} />
    </group>
  );
}

function Cable(): React.ReactElement {
  const geometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(
      cableWaypoints().map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      false,
      'catmullrom',
      0.5
    );
    return new THREE.TubeGeometry(curve, 80, CABLE_RADIUS, 10, false);
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial color="#141414" roughness={0.62} metalness={0.05} />
      </mesh>
      <mesh position={BASE_CONNECTOR.position} castShadow>
        <boxGeometry args={BASE_CONNECTOR.size} />
        <meshStandardMaterial color="#2A2A2A" metalness={0.6} roughness={0.45} />
      </mesh>
    </>
  );
}

/* ------------------------------------------------------------------------ */

export function WorkCell(): React.ReactElement {
  return (
    <>
      <BayShell />
      <FactoryFloor />
      <SafetyTape />
      <BlockWall
        position={[0, WALL_HEIGHT / 2, -WALL_OFFSET]}
        size={[WALL_LENGTH, WALL_HEIGHT, WALL_THICKNESS]}
        faceNormal={[0, 0, 1]}
      />
      <BlockWall
        position={[-WALL_OFFSET, WALL_HEIGHT / 2, 0]}
        size={[WALL_THICKNESS, WALL_HEIGHT, WALL_LENGTH]}
        faceNormal={[1, 0, 0]}
      />
      <CeilingDeck />
      <Services />
      <Pedestal />
      <Table />
      <Tote />
      <Cable />
      <Cabinet />
      <Fence />
      <EStopStation />
      <WarningSigns />
      {BOLLARDS.map((p) => (
        <Bollard key={p.join(',')} position={p} />
      ))}
      <Overhead />
      <ContactShadows
        position={[0, 0.004, 0]}
        opacity={IS_WEB ? 0.4 : 0.5}
        scale={6}
        blur={2.2}
        far={2.6}
        resolution={512}
        color="#000000"
      />
      <fog attach="fog" args={[BAY_FOG, 12, 26]} />
    </>
  );
}
