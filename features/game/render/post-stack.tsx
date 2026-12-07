/* eslint-disable react-hooks/immutability -- postprocessing effects are configured in place by design */

// The post-processing stack that turns a lit 3D scene into the "miniature" look: a blur that follows the
// cat, bloom on bright lights, a colour grade, Khronos Neutral tone mapping and a vignette. Cheaper
// quality tiers drop pieces of it; the lowest renders the scene directly.
import { useFrame, useThree } from "@react-three/fiber";
import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useMemo, useRef } from "react";
import { BrightnessContrastEffect, BloomEffect, HueSaturationEffect, VignetteEffect } from "postprocessing";
import { HalfFloatType, NeutralToneMapping, NoToneMapping, UnsignedByteType, Vector3 } from "three";
import type { TierSpec } from "../quality/tiers";
import type { Vec3 } from "../world/stage-constants";
import { LOOK } from "./look";
import type { TimePreset } from "./time-presets";
import { TiltBokehEffect } from "./tilt-bokeh-effect";
import { viewState } from "../world/view-state";

/** Renders the scene directly, with the same tone mapping the post stack would have used. */
export function PlainRender() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.toneMapping = NeutralToneMapping;
    return () => {
      gl.toneMapping = NoToneMapping;
    };
  }, [gl]);
  useFrame(({ gl: renderer, scene, camera }) => {
    renderer.render(scene, camera);
  }, 1);
  return null;
}

/** The miniature blur: sharp around the cat (wherever it is on screen), strongly blurred above and below. */
function TiltBokeh({ target, samples }: { target: Vec3; samples: number }) {
  const camera = useThree((s) => s.camera);
  const effect = useMemo(() => new TiltBokehEffect(), []);
  const point = useMemo(() => new Vector3(), []);

  useFrame(() => {
    camera.updateMatrixWorld();
    // How far in front of the camera, along its view direction, the cat is: that distance is the one kept in focus.
    point.set(target[0], target[1], target[2]).applyMatrix4(camera.matrixWorldInverse);
    effect.setFocusDistance(-point.z);
    // in the third-person view the miniature blur gives way: the hall is meant to be seen, far and sharp
    const c = viewState.chase;
    const mix = (a: number, b: number) => a + (b - a) * c;
    effect.setOptions({ sharpFar: mix(LOOK.blur.sharpFar, 90), featherFar: mix(LOOK.blur.featherFar, 60), sharpNear: mix(LOOK.blur.sharpNear, 9), featherNear: mix(LOOK.blur.featherNear, 5), maxRadius: mix(LOOK.blur.maxRadius, 5) });
  }, 0.5);

  useEffect(() => {
    effect.setOptions({ ...LOOK.blur, samples });
  }, [effect, samples]);

  useEffect(() => () => effect.dispose(), [effect]);
  return <primitive object={effect} dispose={null} />;
}

export interface PostStackProps {
  tier: TierSpec;
  preset: TimePreset;
  /** The point on the cat that the blur keeps sharp. */
  focus: Vec3;
}

export function PostStack({ tier, preset, focus }: PostStackProps) {
  // The grade follows the live look as the day goes by: the effects are adjusted in place every frame.
  const bloom = useRef<BloomEffect>(null);
  const hueSaturation = useRef<HueSaturationEffect>(null);
  const brightnessContrast = useRef<BrightnessContrastEffect>(null);
  const vignette = useRef<VignetteEffect>(null);
  useFrame(() => {
    if (bloom.current) {
      bloom.current.intensity = preset.bloomIntensity;
      bloom.current.luminanceMaterial.threshold = preset.bloomThreshold;
    }
    if (hueSaturation.current) hueSaturation.current.saturation = preset.saturation;
    if (brightnessContrast.current) brightnessContrast.current.contrast = preset.contrast;
    if (vignette.current) vignette.current.darkness = preset.vignette;
  }, -10);
  return (
    <EffectComposer multisampling={tier.msaa} frameBufferType={tier.frameBuffer === "byte" ? UnsignedByteType : HalfFloatType}>
      {tier.blur && <TiltBokeh target={focus} samples={tier.blurSamples} />}
      {tier.bloom && <Bloom ref={bloom} intensity={preset.bloomIntensity} luminanceThreshold={preset.bloomThreshold} luminanceSmoothing={LOOK.bloom.smoothing} mipmapBlur radius={LOOK.bloom.radius} />}
      <HueSaturation ref={hueSaturation} saturation={preset.saturation} />
      <BrightnessContrast ref={brightnessContrast} contrast={preset.contrast} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      {tier.smaa && <SMAA />}
      <Vignette ref={vignette} offset={LOOK.vignetteOffset} darkness={preset.vignette} />
    </EffectComposer>
  );
}
