/**
 * LR Mate 200iD viewer. Driven by IK joints; does not solve IK.
 * CAD STLs when they load; cylinders otherwise. Platform Canvas from FiberCanvas.
 */
import React, {
  Component,
  lazy,
  Suspense,
  useLayoutEffect,
  useRef,
  type ErrorInfo,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { Platform, View, StyleSheet } from 'react-native';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { HOME_JOINTS, type CartesianPose, type Joints } from '../kinematics';
import {
  DEFAULT_CAMERA_POSITION,
  DEFAULT_FOV,
  DEFAULT_ORBIT,
  fovForAspect,
  type OrbitState,
} from '../viewer/orbit';
import { theme } from '../theme';
import { CadArm } from './CadArm';
import { EndEffector } from './EndEffector';
import { Canvas } from './FiberCanvas';
import { OrbitCapture } from './OrbitCapture';
import { OrbitDriver } from './OrbitDriver';
import { PrimitiveArm } from './PrimitiveArm';
import { StudioEnvironment, StudioLights } from './RobotStudio';
import { WorkCell } from './WorkCell';

function DisabledEffects(): null {
  return null;
}

const RobotEffects = lazy(() =>
  import('./RobotEffects')
    .then((mod) => ({ default: mod.RobotEffects }))
    .catch((error: unknown) => {
      console.warn('RobotEffects failed to load; continuing without post', error);
      return { default: DisabledEffects };
    })
);

class StudioExtrasBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.warn('Studio extras disabled', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.failed) {
      return null;
    }
    return this.props.children;
  }
}

class ArmBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.warn('CAD arm failed; using cylinder arm', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.failed) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export type Position = CartesianPose;

export interface RobotArmProps {
  joints: Joints;
  currentPosition?: CartesianPose | null;
}

/** Widen the lens on narrow viewports so the hero framing survives a portrait strip. */
function AdaptiveLens(): null {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  useLayoutEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    if (!cam.isPerspectiveCamera) {
      return;
    }
    const fov = fovForAspect(size.width / Math.max(1, size.height));
    if (Math.abs(cam.fov - fov) > 1e-3) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }, [camera, size.width, size.height]);
  return null;
}

/** Dev-only handle so the R3F store can be inspected (and frames driven via `advance`) from devtools. */
function DevStoreHandle(): null {
  const state = useThree();
  React.useEffect(() => {
    if (__DEV__) {
      (globalThis as unknown as { __r3f?: unknown }).__r3f = state;
    }
  }, [state]);
  return null;
}

function RobotScene({
  joints,
  currentPosition,
  orbitRef,
}: RobotArmProps & { orbitRef: MutableRefObject<OrbitState> }) {
  return (
    <>
      <color attach="background" args={[theme.bg]} />
      <StudioExtrasBoundary>
        <StudioEnvironment />
        <StudioLights />
        <WorkCell />
        <OrbitDriver orbitRef={orbitRef} />
        <Suspense fallback={null}>
          <RobotEffects />
        </Suspense>
      </StudioExtrasBoundary>
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <ArmBoundary
          fallback={<PrimitiveArm joints={joints} currentPosition={currentPosition} />}
        >
          <CadArm joints={joints} currentPosition={currentPosition} />
          <EndEffector joints={joints} />
        </ArmBoundary>
      </group>
    </>
  );
}

export const RobotArmViewer: React.FC<RobotArmProps> = ({
  joints = HOME_JOINTS,
  currentPosition = null,
}) => {
  const orbitRef = useRef(DEFAULT_ORBIT);
  return (
    <View style={styles.wrap} accessibilityLabel="Robot arm 3D viewport">
      <OrbitCapture orbitRef={orbitRef}>
        <Canvas
          shadows
          camera={{ position: [...DEFAULT_CAMERA_POSITION], fov: DEFAULT_FOV, near: 0.05, far: 28 }}
          style={styles.canvas}
          dpr={Platform.OS === 'web' ? [1, 1.75] : [1, 1.5]}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
        >
          <DevStoreHandle />
          <AdaptiveLens />
          <RobotScene joints={joints} currentPosition={currentPosition} orbitRef={orbitRef} />
        </Canvas>
      </OrbitCapture>
    </View>
  );
};

export default RobotArmViewer;

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: theme.bg,
    minHeight: 220,
    position: 'relative',
  },
  canvas: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: theme.bg,
  },
});
