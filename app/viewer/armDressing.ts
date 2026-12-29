/**
 * Headless specs for what hangs on the arm: label decals, flange hardware and
 * the end effector. Metres, in each URDF link's local frame (link_6: +x out
 * of the flange face, which sits at the link origin). No THREE.
 */
import type { CadLinkId } from './cadFrames';

export type Vec3 = [number, number, number];
export type DecalKind = 'nameplate' | 'warning';

export type DecalSpec = {
  link: CadLinkId;
  kind: DecalKind;
  /** Projector centre on the link surface. */
  position: Vec3;
  /** Projector Euler XYZ; the decal projects along the projector's −z. */
  rotation: Vec3;
  /** Projector box: x = text direction, y = text height, z = projection depth. */
  size: Vec3;
};

/**
 * Upper arm (link_2) is a flat-sided casting, ±0.113 in local y, standing
 * along local +z at HOME. Forearm (link_4) runs along +x, ±0.052 in y.
 * Rotations: [π/2,0,π/2] looks along +y with text running up +z;
 * [−π/2,0,−π/2] is the mirror for the other face; [π/2,0,0] looks along +y
 * with text along +x.
 */
export const ARM_DECALS: DecalSpec[] = [
  {
    link: 'link_2',
    kind: 'nameplate',
    position: [0, -0.113, 0.19],
    rotation: [Math.PI / 2, 0, Math.PI / 2],
    size: [0.17, 0.045, 0.09],
  },
  {
    link: 'link_2',
    kind: 'nameplate',
    position: [0, 0.113, 0.19],
    rotation: [-Math.PI / 2, 0, -Math.PI / 2],
    size: [0.17, 0.045, 0.09],
  },
  {
    link: 'link_4',
    kind: 'warning',
    position: [0.26, -0.052, 0.012],
    rotation: [Math.PI / 2, 0, 0],
    size: [0.06, 0.045, 0.06],
  },
];

/** Local y-thickness of the links that carry decals; projection depth must stay inside. */
export const LINK_THICKNESS_Y: Partial<Record<CadLinkId, number>> = {
  link_2: 0.226,
  link_4: 0.104,
};

/**
 * Pneumatic parallel gripper on an ISO 9409-1-31.5-4-M5 adapter plate.
 * Everything in link_6 frame: plate on the flange face (x = 0), body behind
 * it, fingers reaching out along +x.
 */
export const GRIPPER = {
  plate: { radius: 0.03, thickness: 0.008 },
  boltPcdRadius: 0.0315 / 2,
  boltRadius: 0.0035,
  boltHeight: 0.004,
  body: { size: [0.034, 0.05, 0.038] as Vec3 },
  finger: { size: [0.03, 0.01, 0.016] as Vec3, gap: 0.03 },
  fittingRadius: 0.004,
  fittingLength: 0.009,
  hoseRadius: 0.003,
};

export function gripperBodyCenterX(): number {
  return GRIPPER.plate.thickness + GRIPPER.body.size[0] / 2;
}

export function gripperFingerCenterX(): number {
  return GRIPPER.plate.thickness + GRIPPER.body.size[0] + GRIPPER.finger.size[0] / 2;
}

/** Distance from the flange face to the fingertips. */
export function gripperTipX(): number {
  return GRIPPER.plate.thickness + GRIPPER.body.size[0] + GRIPPER.finger.size[0];
}

/** Adapter-plate bolt centres (y,z) on the ISO pitch circle, 45° off the axes. */
export function plateBoltYZ(): Array<[number, number]> {
  const r = GRIPPER.boltPcdRadius;
  return [45, 135, 225, 315].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
}

/** Push-in fittings on the body's +z face, one per finger side. */
export function fittingPositions(): Vec3[] {
  const x = gripperBodyCenterX();
  const z = GRIPPER.body.size[2] / 2;
  return [
    [x, -0.012, z],
    [x, 0.012, z],
  ];
}

/**
 * Short air hose from each fitting looping back to a bulkhead block on the
 * adapter plate — plumbed through the hollow wrist, so nothing has to cross a
 * joint. Returns waypoints for a Catmull-Rom tube.
 */
export function hoseWaypoints(side: -1 | 1): Vec3[] {
  const [fx, , fz] = fittingPositions()[side < 0 ? 0 : 1];
  const y = 0.012 * side;
  return [
    [fx, y, fz + GRIPPER.fittingLength],
    [fx + 0.004, y + 0.006 * side, fz + 0.03],
    [fx - 0.012, y + 0.014 * side, fz + 0.034],
    [GRIPPER.plate.thickness * 0.5, y + 0.016 * side, GRIPPER.plate.radius - 0.004],
  ];
}

/** Visual tool frame (UTOOL at the fingertips): short, thin, no emissive. */
export const TOOL_FRAME = { axisLength: 0.036, axisRadius: 0.0018 };
