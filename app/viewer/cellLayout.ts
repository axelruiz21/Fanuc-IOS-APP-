/**
 * Headless work-cell dressing layout. Meters, world Y-up, robot base at the
 * origin facing +x. No THREE, no WebGL — WorkCell.tsx turns this into meshes.
 */
export type Vec3 = [number, number, number];

/* ------------------------------------------------------------------------ */
/* Floor, tape, bay                                                          */
/* ------------------------------------------------------------------------ */

/** Visible slab; the concrete maps repeat every CONCRETE_TILE_METERS across it. */
export const FLOOR_SIZE = 14;
/** Yellow floor tape: 80 mm strip whose outer edge is 1.12 m from the base. */
export const TAPE_INNER = 1.04;
export const TAPE_OUTER = 1.12;
export const TAPE_LIFT = 0.0015;

export type TapeStrip = { center: Vec3; length: number; width: number; rotationY: number };

/** Four strips forming the square; strips overlap at the corners. */
export function tapeStrips(): TapeStrip[] {
  const mid = (TAPE_INNER + TAPE_OUTER) / 2;
  const width = TAPE_OUTER - TAPE_INNER;
  const length = TAPE_OUTER * 2;
  return [
    { center: [0, TAPE_LIFT, -mid], length, width, rotationY: 0 },
    { center: [0, TAPE_LIFT, mid], length, width, rotationY: 0 },
    { center: [-mid, TAPE_LIFT, 0], length, width, rotationY: Math.PI / 2 },
    { center: [mid, TAPE_LIFT, 0], length, width, rotationY: Math.PI / 2 },
  ];
}

/** Painted block walls on the back (−z) and left (−x) of the bay. */
export const WALL_OFFSET = 2.72;
export const WALL_LENGTH = 5.6;
export const WALL_HEIGHT = 3.4;
export const WALL_THICKNESS = 0.08;
/** Darker dado band at the bottom of the walls. */
export const DADO_HEIGHT = 1.1;
export const CEILING_Y = 3.4;
/** Electrical conduit run along the back wall, dropping to the panel. */
export const CONDUIT_Y = 2.35;
export const CONDUIT_RADIUS = 0.018;
export const ELECTRICAL_PANEL = {
  position: [0.9, 1.45, -WALL_OFFSET + WALL_THICKNESS / 2 + 0.1] as Vec3,
  size: [0.6, 0.8, 0.2] as Vec3,
};

/* ------------------------------------------------------------------------ */
/* Guard fence                                                               */
/* ------------------------------------------------------------------------ */

/** Fence runs sit just outside the yellow tape square (tape outer edge ≈ 1.12 m). */
export const CELL_HALF = 1.8;
export const FENCE_HEIGHT = 1.45;
export const FENCE_POST_SIZE = 0.045;
export const FENCE_PANEL_BOTTOM = 0.1;
export const FENCE_POST_SPACING = 0.82;
/**
 * Runs stop short of the camera side so the cell reads open toward +x / +z.
 * The back run ends behind the cabinet so no post crosses the arm silhouette
 * from the hero camera; the left run continues toward the viewer.
 */
export const FENCE_BACK_END = -0.45;
export const FENCE_LEFT_END = 1.2;
/** Welded-wire panel: 4 mm wire on a 50 × 100 mm grid inside a 25 mm frame. */
export const FENCE_MESH_PITCH = 0.05;
export const FENCE_WIRE_PITCH_X = 0.05;
export const FENCE_WIRE_PITCH_Y = 0.1;
export const FENCE_WIRE_RADIUS = 0.002;
export const FENCE_FRAME = 0.025;

export type FencePanel = { center: Vec3; length: number; rotationY: number };
export type FenceLayout = { posts: Vec3[]; panels: FencePanel[] };

function fenceRun(from: number, to: number, fixed: number, axis: 'x' | 'z'): FenceLayout {
  const length = to - from;
  const segments = Math.max(1, Math.ceil(length / FENCE_POST_SPACING));
  const step = length / segments;
  const posts: Vec3[] = [];
  const panels: FencePanel[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = from + step * i;
    posts.push(axis === 'x' ? [t, 0, fixed] : [fixed, 0, t]);
  }
  const panelY = FENCE_PANEL_BOTTOM + (FENCE_HEIGHT - FENCE_PANEL_BOTTOM) / 2;
  for (let i = 0; i < segments; i += 1) {
    const mid = from + step * (i + 0.5);
    panels.push({
      center: axis === 'x' ? [mid, panelY, fixed] : [fixed, panelY, mid],
      length: step - FENCE_POST_SIZE,
      rotationY: axis === 'x' ? 0 : Math.PI / 2,
    });
  }
  return { posts, panels };
}

/** L-shaped guard: back run along z = -CELL_HALF, left run along x = -CELL_HALF. */
export function fenceLayout(): FenceLayout {
  const back = fenceRun(-CELL_HALF, FENCE_BACK_END, -CELL_HALF, 'x');
  const left = fenceRun(-CELL_HALF, FENCE_LEFT_END, -CELL_HALF, 'z');
  // Both runs start at the shared corner post; keep one copy.
  return { posts: [...back.posts, ...left.posts.slice(1)], panels: [...back.panels, ...left.panels] };
}

/** One wire of a mesh panel, in the panel's local frame (x along, y up). */
export type FenceWire = { x: number; y: number; length: number; vertical: boolean };

/** Interior wires of one panel; the 25 mm frame closes the edges. */
export function fenceWires(panelLength: number, panelHeight: number): FenceWire[] {
  const inner = panelLength - FENCE_FRAME * 2;
  const innerH = panelHeight - FENCE_FRAME * 2;
  const wires: FenceWire[] = [];
  const nx = Math.max(2, Math.round(inner / FENCE_WIRE_PITCH_X));
  for (let i = 1; i < nx; i += 1) {
    wires.push({ x: -inner / 2 + (inner * i) / nx, y: 0, length: innerH, vertical: true });
  }
  const ny = Math.max(2, Math.round(innerH / FENCE_WIRE_PITCH_Y));
  for (let j = 1; j < ny; j += 1) {
    wires.push({ x: 0, y: -innerH / 2 + (innerH * j) / ny, length: inner, vertical: false });
  }
  return wires;
}

/** E-stop station on the end post of the left run, facing the cell opening (+z). */
export const ESTOP = {
  position: [-CELL_HALF, 1.05, FENCE_LEFT_END + FENCE_POST_SIZE / 2 + 0.03] as Vec3,
  size: [0.08, 0.1, 0.06] as Vec3,
  buttonRadius: 0.02,
};

export type Sign = { center: Vec3; size: [number, number]; rotationY: number };

/**
 * Warning signs hung on the inside of the mesh: one on the last left-run panel
 * facing +x (seen when orbiting to the opening) and one on the back run beside
 * the cabinet facing +z, which the hero camera sees between the posts.
 */
export function warningSigns(): Sign[] {
  const { panels } = fenceLayout();
  const left = panels[panels.length - 1];
  const backPanels = panels.filter((p) => p.rotationY === 0);
  const back = backPanels[Math.min(1, backPanels.length - 1)];
  return [
    { center: [left.center[0] + 0.012, 1.22, left.center[2]], size: [0.3, 0.21], rotationY: Math.PI / 2 },
    { center: [back.center[0], 1.22, back.center[2] + 0.012], size: [0.3, 0.21], rotationY: 0 },
  ];
}

/* ------------------------------------------------------------------------ */
/* Controller cabinet, pendant, cable                                        */
/* ------------------------------------------------------------------------ */

export const CABINET = {
  position: [-0.92, 0, -1.02] as Vec3,
  size: [0.5, 0.74, 0.4] as Vec3,
  rotationY: 0.42,
};

/** Three-tier stack light on the cabinet top, in the cabinet's local frame. */
export const STACK_LIGHT = {
  offset: [-0.15, 0, -0.1] as Vec3,
  poleHeight: 0.14,
  poleRadius: 0.008,
  segmentHeight: 0.05,
  radius: 0.026,
};

/** Teach pendant hanging on the cabinet door (local frame; door is the +z face). */
export const PENDANT = {
  size: [0.19, 0.26, 0.045] as Vec3,
  /** centre offset along the door: x across, y up from the floor */
  offset: [0.1, 0.42] as [number, number],
  screen: [0.14, 0.1] as [number, number],
  estopRadius: 0.016,
  /** coiled cord: turns and coil radius */
  coilTurns: 9,
  coilRadius: 0.018,
};

/** Dress cable: base connector → floor → cabinet underside. */
export function cableWaypoints(): Vec3[] {
  return [
    [-0.15, 0.15, 0.03],
    [-0.3, 0.06, 0.04],
    [-0.5, 0.022, -0.08],
    [-0.72, 0.022, -0.5],
    [-0.86, 0.022, -0.82],
    [-0.92, 0.12, -0.92],
  ];
}

export const CABLE_RADIUS = 0.013;
export const BASE_CONNECTOR = { position: [-0.12, 0.15, 0.03] as Vec3, size: [0.05, 0.09, 0.11] as Vec3 };

/* ------------------------------------------------------------------------ */
/* Bollards, overhead, table, tote                                           */
/* ------------------------------------------------------------------------ */

export const BOLLARD_RADIUS = 0.07;
export const BOLLARD_HEIGHT = 0.8;
/** Outside the tape on the open side, and outside the hero frame so they do not crowd the arm. */
export const BOLLARDS: Vec3[] = [
  [1.85, 0, 1.6],
  [-1.2, 0, 1.75],
];

export const BEAM_Y = 2.86;
export const BEAM_SECTION = 0.16;
export const BEAM_LENGTH = 5.6;
export const FIXTURE_Y = 2.72;
/** z positions shared by the ceiling beams and the fixtures that hang from them. */
export const OVERHEAD_Z: number[] = [-0.9, -0.15, 0.35];
export const FIXTURE_X: number[] = [-0.85, 0.1, 0.95];

/** Machined slugs on the weld table, in the table group's local frame. */
export const TABLE_TOP_Y = 0.36;
export const TABLE_PARTS: Vec3[] = [
  [-0.12, TABLE_TOP_Y + 0.045, 0.08],
  [-0.05, TABLE_TOP_Y + 0.045, -0.1],
  [0.14, TABLE_TOP_Y + 0.045, 0.1],
];
export const TABLE_PART_RADIUS = 0.022;
export const TABLE_PART_HEIGHT = 0.05;

/** Open-top parts tote on the floor beside the table, inside the tape where a picker would stage it. */
export const TOTE = {
  position: [0.55, 0, -0.95] as Vec3,
  size: [0.4, 0.22, 0.3] as Vec3,
  wall: 0.012,
};

export function xzDistance(p: Vec3): number {
  return Math.hypot(p[0], p[2]);
}
