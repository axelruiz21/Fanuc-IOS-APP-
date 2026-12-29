import React, {
  Component,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import {
  Bloom,
  ChromaticAberration,
  DepthOfField,
  EffectComposer,
  N8AO,
  Noise,
  SMAA,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import type { EffectComposer as EffectComposerImpl } from 'postprocessing';
import * as THREE from 'three';
import { DEFAULT_ORBIT_TARGET } from '../viewer/orbit';

/** Autofocus on the arm's working volume; the fence and walls fall off softly. */
const FOCUS_TARGET = new THREE.Vector3(...DEFAULT_ORBIT_TARGET);
/** Sub-pixel fringing at the frame edge only, like a real wide-ish lens. */
const CA_OFFSET = new THREE.Vector2(0.00045, 0.00045);

type EffectsErrorHandler = (error: unknown, componentStack?: string | null) => void;

class EffectsBoundary extends Component<
  { onError: EffectsErrorHandler; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError(error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.failed) {
      return null;
    }
    return this.props.children;
  }
}

function GuardedEffectComposer({
  onError,
}: {
  onError: EffectsErrorHandler;
}): React.ReactElement {
  const composerRef = useRef<EffectComposerImpl | null>(null);

  useLayoutEffect(() => {
    const composer = composerRef.current;
    if (!composer) {
      return;
    }
    const originalRender = composer.render;
    let failed = false;
    const guardedRender: typeof originalRender = (deltaTime) => {
      if (failed) {
        return;
      }
      try {
        originalRender.call(composer, deltaTime);
      } catch (error) {
        failed = true;
        onError(error);
      }
    };
    composer.render = guardedRender;
    return () => {
      if (composer.render === guardedRender) {
        composer.render = originalRender;
      }
    };
  }, [onError]);

  /*
   * Half-float scene buffer so the fixtures' emissive and the clearcoat
   * highlights survive into Bloom. Three skips its own tone mapping when
   * rendering into the composer target, so the ToneMapping pass is the only
   * one.
   *
   * Pass order is constrained by buffer parity: the composer's depth texture
   * belongs to its first buffer, and every pass that swaps flips which buffer
   * the next pass writes. N8AO swaps once, so a depth-reading pass placed
   * straight after it would write into the buffer that owns the depth it
   * samples (a WebGL feedback loop → blank frame). ChromaticAberration is a
   * convolution effect, so it always gets its own pass; putting it between
   * N8AO and the depth-of-field group restores even parity for that group.
   * Order: AO · fringe · (DoF + Bloom + ACES + grain + vignette) · SMAA.
   */
  return (
    <EffectComposer
      ref={composerRef}
      multisampling={0}
      frameBufferType={THREE.HalfFloatType}
    >
      <N8AO aoRadius={0.25} distanceFalloff={0.6} intensity={2.0} quality="medium" halfRes />
      <ChromaticAberration offset={CA_OFFSET} radialModulation modulationOffset={0.4} />
      <DepthOfField target={FOCUS_TARGET} focalLength={0.075} bokehScale={1.5} height={540} />
      <Bloom luminanceThreshold={1.1} luminanceSmoothing={0.25} intensity={0.3} radius={0.6} mipmapBlur />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Noise premultiply blendFunction={BlendFunction.OVERLAY} opacity={0.22} />
      <Vignette offset={0.3} darkness={0.5} eskil={false} />
      <SMAA />
    </EffectComposer>
  );
}

export function RobotEffects(): React.ReactElement | null {
  const [failed, setFailed] = useState(false);
  const handleError = useCallback<EffectsErrorHandler>((error, componentStack) => {
    console.warn('RobotEffects disabled after composer error', error, componentStack ?? '');
    setFailed(true);
  }, []);
  if (failed) {
    return null;
  }
  return (
    <EffectsBoundary onError={handleError}>
      <GuardedEffectComposer onError={handleError} />
    </EffectsBoundary>
  );
}
