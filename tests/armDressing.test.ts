import {
  ARM_DECALS,
  GRIPPER,
  LINK_THICKNESS_Y,
  TOOL_FRAME,
  fittingPositions,
  gripperBodyCenterX,
  gripperFingerCenterX,
  gripperTipX,
  hoseWaypoints,
  plateBoltYZ,
} from '../app/viewer/armDressing';

describe('arm decals', () => {
  it('sit on the flat side faces of the upper arm and forearm', () => {
    expect(ARM_DECALS.length).toBeGreaterThanOrEqual(3);
    for (const d of ARM_DECALS) {
      const thickness = LINK_THICKNESS_Y[d.link];
      expect(thickness).toBeDefined();
      // Projector centre on the face, depth short of the far face.
      expect(Math.abs(d.position[1])).toBeCloseTo((thickness as number) / 2, 3);
      expect(d.size[2]).toBeLessThan(thickness as number);
      expect(d.size[0]).toBeGreaterThan(d.size[1]);
      for (const n of [...d.position, ...d.rotation, ...d.size]) {
        expect(Number.isFinite(n)).toBe(true);
      }
    }
  });

  it('labels both sides of the upper arm with the model name', () => {
    const plates = ARM_DECALS.filter((d) => d.kind === 'nameplate' && d.link === 'link_2');
    expect(plates).toHaveLength(2);
    expect(Math.sign(plates[0].position[1])).toBe(-Math.sign(plates[1].position[1]));
  });
});

describe('gripper', () => {
  it('stacks plate, body and fingers out along +x without overlap', () => {
    expect(gripperBodyCenterX()).toBeGreaterThan(GRIPPER.plate.thickness);
    expect(gripperFingerCenterX()).toBeGreaterThan(gripperBodyCenterX() + GRIPPER.body.size[0] / 2);
    expect(gripperTipX()).toBeCloseTo(
      GRIPPER.plate.thickness + GRIPPER.body.size[0] + GRIPPER.finger.size[0],
      9
    );
    // Compact EOAT: well under the 80 mm wrist offset so the lessons' poses still read.
    expect(gripperTipX()).toBeLessThan(0.08);
  });

  it('puts four bolts on the ISO 31.5 mm pitch circle inside the plate', () => {
    const bolts = plateBoltYZ();
    expect(bolts).toHaveLength(4);
    for (const [y, z] of bolts) {
      expect(Math.hypot(y, z)).toBeCloseTo(0.01575, 5);
      expect(Math.hypot(y, z) + GRIPPER.boltRadius).toBeLessThan(GRIPPER.plate.radius);
    }
  });

  it('keeps the fingers inside the plate footprint and the fittings on the body', () => {
    expect(GRIPPER.finger.gap / 2 + GRIPPER.finger.size[1]).toBeLessThan(GRIPPER.plate.radius);
    for (const f of fittingPositions()) {
      expect(f[2]).toBeCloseTo(GRIPPER.body.size[2] / 2, 9);
      expect(Math.abs(f[1])).toBeLessThan(GRIPPER.body.size[1] / 2);
    }
  });

  it('routes each hose from its fitting back to the plate without crossing x < 0', () => {
    for (const side of [-1, 1] as const) {
      const pts = hoseWaypoints(side);
      expect(pts.length).toBeGreaterThanOrEqual(4);
      expect(pts[0][2]).toBeGreaterThan(GRIPPER.body.size[2] / 2);
      expect(pts[pts.length - 1][0]).toBeGreaterThan(0);
      expect(pts[pts.length - 1][0]).toBeLessThanOrEqual(GRIPPER.plate.thickness);
      for (const p of pts) {
        expect(p[0]).toBeGreaterThanOrEqual(0);
        expect(Math.sign(p[1])).toBe(side);
      }
    }
  });

  it('keeps the tool-frame gizmo small and thin', () => {
    expect(TOOL_FRAME.axisLength).toBeLessThan(0.05);
    expect(TOOL_FRAME.axisRadius).toBeLessThan(0.003);
  });
});
