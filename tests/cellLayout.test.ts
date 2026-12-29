import {
  BOLLARDS,
  CABINET,
  CELL_HALF,
  FENCE_HEIGHT,
  FENCE_PANEL_BOTTOM,
  FENCE_POST_SPACING,
  OVERHEAD_Z,
  cableWaypoints,
  fenceLayout,
  xzDistance,
} from '../app/viewer/cellLayout';

/** LR Mate 200iD reach is ~0.72 m; nothing structural may sit inside 1.2 m. */
const KEEP_OUT = 1.2;
/** Yellow tape outer edge: SAFETY_OUTER (0.14) × 8 m floor = 1.12 m. */
const TAPE_OUTER = 1.12;

describe('fence layout', () => {
  const { posts, panels } = fenceLayout();

  it('forms an L of several bays with one shared corner post', () => {
    expect(posts.length).toBeGreaterThanOrEqual(6);
    const corners = posts.filter((p) => p[0] === -CELL_HALF && p[2] === -CELL_HALF);
    expect(corners).toHaveLength(1);
    expect(panels.length).toBe(posts.length - 1);
  });

  it('keeps every post outside the robot keep-out and behind the tape', () => {
    for (const p of posts) {
      expect(xzDistance(p)).toBeGreaterThan(KEEP_OUT);
      expect(Math.min(p[0], p[2])).toBeLessThanOrEqual(-CELL_HALF);
    }
  });

  it('ends the back run behind the robot so no post crosses the arm from the hero camera', () => {
    const backPosts = posts.filter((p) => p[2] === -CELL_HALF);
    expect(Math.max(...backPosts.map((p) => p[0]))).toBeLessThan(0);
  });

  it('sizes panels to the bay and lifts them off the floor', () => {
    for (const panel of panels) {
      expect(panel.length).toBeGreaterThan(0.3);
      expect(panel.length).toBeLessThan(FENCE_POST_SPACING);
      expect(panel.center[1]).toBeGreaterThan(FENCE_PANEL_BOTTOM);
      expect(panel.center[1]).toBeLessThan(FENCE_HEIGHT);
    }
  });
});

describe('cabinet and cable', () => {
  it('parks the controller inside the fenced corner, clear of the arm', () => {
    expect(CABINET.position[0]).toBeGreaterThan(-CELL_HALF);
    expect(CABINET.position[2]).toBeGreaterThan(-CELL_HALF);
    expect(xzDistance(CABINET.position)).toBeGreaterThan(0.9);
  });

  it('runs the dress cable from the base to the cabinet along the floor', () => {
    const pts = cableWaypoints();
    expect(pts.length).toBeGreaterThanOrEqual(4);
    const first = pts[0];
    const last = pts[pts.length - 1];
    expect(xzDistance(first)).toBeLessThan(0.25);
    expect(first[1]).toBeGreaterThan(0);
    expect(Math.abs(last[0] - CABINET.position[0])).toBeLessThan(CABINET.size[0] / 2 + 0.1);
    expect(Math.abs(last[2] - CABINET.position[2])).toBeLessThan(CABINET.size[2] / 2 + 0.1);
    for (const p of pts.slice(1, -1)) {
      expect(p[1]).toBeLessThan(0.1);
    }
  });
});

describe('bollards and overhead', () => {
  it('places bollards outside the tape on the open side', () => {
    expect(BOLLARDS.length).toBeGreaterThanOrEqual(2);
    for (const b of BOLLARDS) {
      expect(xzDistance(b)).toBeGreaterThan(TAPE_OUTER);
      expect(b[2]).toBeGreaterThan(0);
    }
  });

  it('gives every fixture a beam to hang from', () => {
    expect(new Set(OVERHEAD_Z).size).toBe(OVERHEAD_Z.length);
    expect(OVERHEAD_Z.length).toBeGreaterThanOrEqual(2);
  });
});

describe('pass-2 dressing', () => {
  const layout = require('../app/viewer/cellLayout') as typeof import('../app/viewer/cellLayout');

  it('keeps the tape outer edge at 1.12 m and makes it a real 80 mm strip', () => {
    expect(layout.TAPE_OUTER).toBeCloseTo(TAPE_OUTER, 6);
    expect(layout.TAPE_OUTER - layout.TAPE_INNER).toBeCloseTo(0.08, 6);
    const strips = layout.tapeStrips();
    expect(strips).toHaveLength(4);
    for (const s of strips) {
      expect(s.width).toBeCloseTo(0.08, 6);
      expect(s.length).toBeGreaterThanOrEqual(layout.TAPE_OUTER * 2);
      expect(s.center[1]).toBeGreaterThan(0);
      expect(s.center[1]).toBeLessThan(0.01);
    }
  });

  it('instances mesh wires on a 50 × 100 mm grid inside the frame', () => {
    const { panels } = layout.fenceLayout();
    const panelHeight = layout.FENCE_HEIGHT - layout.FENCE_PANEL_BOTTOM;
    const wires = layout.fenceWires(panels[0].length, panelHeight);
    const verticals = wires.filter((w) => w.vertical);
    const horizontals = wires.filter((w) => !w.vertical);
    expect(verticals.length).toBeGreaterThan(8);
    expect(horizontals.length).toBeGreaterThan(8);
    const vx = verticals.map((w) => w.x).sort((a, b) => a - b);
    for (let i = 1; i < vx.length; i += 1) {
      expect(vx[i] - vx[i - 1]).toBeCloseTo(layout.FENCE_WIRE_PITCH_X, 1);
    }
    const hy = horizontals.map((w) => w.y).sort((a, b) => a - b);
    for (let i = 1; i < hy.length; i += 1) {
      expect(hy[i] - hy[i - 1]).toBeCloseTo(layout.FENCE_WIRE_PITCH_Y, 1);
    }
    for (const w of wires) {
      expect(Math.abs(w.x)).toBeLessThan(panels[0].length / 2);
      expect(Math.abs(w.y)).toBeLessThan(panelHeight / 2);
    }
  });

  it('puts the E-stop and warning sign at the cell opening, off the robot', () => {
    expect(layout.ESTOP.position[0]).toBeCloseTo(-layout.CELL_HALF, 6);
    expect(layout.ESTOP.position[2]).toBeGreaterThan(layout.FENCE_LEFT_END);
    expect(layout.ESTOP.position[1]).toBeGreaterThan(0.9);
    expect(layout.ESTOP.position[1]).toBeLessThan(1.3);
    const signs = layout.warningSigns();
    expect(signs).toHaveLength(2);
    for (const sign of signs) {
      expect(xzDistance(sign.center)).toBeGreaterThan(KEEP_OUT);
      expect(sign.center[1]).toBeLessThan(layout.FENCE_HEIGHT);
      expect(sign.center[1]).toBeGreaterThan(layout.FENCE_PANEL_BOTTOM);
    }
    // The back-run sign faces the hero camera (+z) from behind the cabinet.
    expect(signs[1].rotationY).toBe(0);
    expect(signs[1].center[2]).toBeGreaterThan(-layout.CELL_HALF);
    expect(signs[1].center[0]).toBeLessThan(0);
  });

  it('keeps the walls behind the fence and under the ceiling', () => {
    expect(layout.WALL_OFFSET).toBeGreaterThan(layout.CELL_HALF);
    expect(layout.WALL_HEIGHT).toBeLessThanOrEqual(layout.CEILING_Y);
    expect(layout.DADO_HEIGHT).toBeLessThan(layout.WALL_HEIGHT);
    expect(layout.ELECTRICAL_PANEL.position[2]).toBeGreaterThan(-layout.WALL_OFFSET);
    expect(layout.CONDUIT_Y).toBeLessThan(layout.WALL_HEIGHT);
  });

  it('keeps bollards out of the hero cone but inside the floor', () => {
    const cam = [1.35, 1.0, 2.0];
    const target = [0.05, 0.42, -0.05];
    const f = [target[0] - cam[0], target[1] - cam[1], target[2] - cam[2]];
    const fl = Math.hypot(f[0], f[1], f[2]);
    for (const b of BOLLARDS) {
      const v = [b[0] - cam[0], 0.4 - cam[1], b[2] - cam[2]];
      const vl = Math.hypot(v[0], v[1], v[2]);
      const cos = (v[0] * f[0] + v[1] * f[1] + v[2] * f[2]) / (vl * fl);
      // Outside a 30° half-angle cone (wider than any supported aspect shows).
      expect(cos).toBeLessThan(Math.cos((30 * Math.PI) / 180));
      expect(Math.max(Math.abs(b[0]), Math.abs(b[2]))).toBeLessThan(layout.FLOOR_SIZE / 2);
    }
  });

  it('builds the tote as a real open box', () => {
    expect(layout.TOTE.position[1]).toBe(0);
    expect(layout.TOTE.wall).toBeLessThan(layout.TOTE.size[0] / 4);
    expect(xzDistance(layout.TOTE.position)).toBeGreaterThan(0.9);
  });
});
