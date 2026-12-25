"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import Image from "next/image";

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;
  uniform sampler2D uColor;
  uniform sampler2D uDepth;
  uniform vec2 uPointer;
  uniform vec2 uResolution;
  uniform float uImageAspect;
  uniform float uScroll;
  uniform float uWarmGlow;
  uniform float uRedPulse;
  uniform float uTime;
  varying vec2 vUv;

  vec2 coverUv(vec2 uv, float viewAspect, float imgAspect) {
    vec2 outUv = uv;
    if (viewAspect > imgAspect) {
      float scale = imgAspect / viewAspect;
      outUv.y = (uv.y - 0.5) * scale + 0.5;
    } else {
      float scale = viewAspect / imgAspect;
      outUv.x = (uv.x - 0.5) * scale + 0.56;
    }
    return outUv;
  }

  void main() {
    float viewAspect = uResolution.x / max(uResolution.y, 1.0);
    // Keep slight internal zoom (1.045) so <1.8% parallax never exposes borders
    vec2 baseUv = (vUv - 0.5) / 1.045 + 0.5;
    vec2 uv = coverUv(baseUv, viewAspect, uImageAspect);

    float depth = texture2D(uDepth, clamp(uv, 0.002, 0.998)).r;

    // Smooth 3D depth parallax strictly under 2%
    vec2 shift = uPointer * (depth - 0.35) * 0.017;
    shift.y += (uScroll - 0.5) * (depth - 0.32) * 0.015;

    vec2 pUv = clamp(uv + shift, 0.002, 0.998);
    vec3 col = texture2D(uColor, pUv).rgb;

    // Warm window twinkle on dusk/night facades
    if (uWarmGlow > 0.01) {
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      float winMask = smoothstep(0.55, 0.92, lum);
      float twinkle = 0.86 + 0.14 * sin(uTime * 1.45 + floor(pUv.x * 24.0) * 3.1 + floor(pUv.y * 14.0) * 5.7);
      col += vec3(0.14, 0.09, 0.03) * winMask * twinkle * uWarmGlow;
    }

    // Red SOS pulse aligned to the lit red window in night.png (~0.62, 0.59 in GL UV)
    if (uRedPulse > 0.01) {
      vec2 wPos = vec2(0.618, 0.592);
      vec2 d = (pUv - wPos) * vec2(1.4, 1.0);
      float halo = exp(-dot(d, d) * 46.0);
      float pulse = 0.55 + 0.45 * sin(uTime * 2.5);
      col += vec3(0.79, 0.16, 0.18) * halo * pulse * uRedPulse * 0.85;
    }

    // Subtle filmic vignette
    vec2 vg = vUv - 0.5;
    col *= 1.0 - dot(vg, vg) * 0.18;

    gl_FragColor = vec4(col, 1.0);
  }
`;

function DepthPlane({
  imageSrc,
  depthSrc,
  pointerRef,
  scrollRef,
  sceneIndex,
  warmGlow,
  redPulse,
}: {
  imageSrc: string;
  depthSrc: string;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  scrollRef: React.MutableRefObject<number[]>;
  sceneIndex: number;
  warmGlow: number;
  redPulse: number;
}) {
  const { size } = useThree();
  const smoothedPointer = useRef(new THREE.Vector2(0, 0));
  const smoothedScroll = useRef(0.5);

  const [colorTex, depthTex] = useMemo(() => {
    const loader = new THREE.TextureLoader();
    const ct = loader.load(imageSrc);
    ct.colorSpace = THREE.SRGBColorSpace;
    ct.minFilter = THREE.LinearFilter;
    ct.magFilter = THREE.LinearFilter;
    ct.wrapS = THREE.ClampToEdgeWrapping;
    ct.wrapT = THREE.ClampToEdgeWrapping;

    const dt = loader.load(depthSrc);
    dt.minFilter = THREE.LinearFilter;
    dt.magFilter = THREE.LinearFilter;
    dt.wrapS = THREE.ClampToEdgeWrapping;
    dt.wrapT = THREE.ClampToEdgeWrapping;
    return [ct, dt];
  }, [imageSrc, depthSrc]);

  useEffect(() => {
    return () => {
      colorTex.dispose();
      depthTex.dispose();
    };
  }, [colorTex, depthTex]);

  const uniforms = useMemo(
    () => ({
      uColor: { value: colorTex },
      uDepth: { value: depthTex },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uResolution: { value: new THREE.Vector2(1440, 900) },
      uImageAspect: { value: 1.6 },
      uScroll: { value: 0.5 },
      uWarmGlow: { value: warmGlow },
      uRedPulse: { value: redPulse },
      uTime: { value: 0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [colorTex, depthTex]
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const k = 1 - Math.exp(-dt * 5.0);
    smoothedPointer.current.x += (pointerRef.current.x - smoothedPointer.current.x) * k;
    smoothedPointer.current.y += (pointerRef.current.y - smoothedPointer.current.y) * k;
    const targetScroll = scrollRef.current[sceneIndex] ?? 0.5;
    smoothedScroll.current += (targetScroll - smoothedScroll.current) * k;

    uniforms.uPointer.value.copy(smoothedPointer.current);
    uniforms.uResolution.value.set(size.width, size.height);
    uniforms.uScroll.value = smoothedScroll.current;
    uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <mesh>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        uniforms={uniforms}
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  );
}

export function DepthScene({
  imageSrc,
  depthSrc,
  fallbackSrc,
  alt,
  pointerRef,
  scrollRef,
  sceneIndex,
  warmGlow = 0,
  redPulse = 0,
  reducedMotion = false,
  priority = false,
}: {
  imageSrc: string;
  depthSrc: string;
  fallbackSrc: string;
  alt: string;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  scrollRef: React.MutableRefObject<number[]>;
  sceneIndex: number;
  warmGlow?: number;
  redPulse?: number;
  reducedMotion?: boolean;
  priority?: boolean;
}) {
  const [webglReady, setWebglReady] = useState(false);

  useEffect(() => {
    if (reducedMotion) return;
    try {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl2") || c.getContext("webgl");
      if (gl) setWebglReady(true);
    } catch {
      setWebglReady(false);
    }
  }, [reducedMotion]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <Image
        src={fallbackSrc}
        alt={alt}
        fill
        priority={priority}
        sizes="100vw"
        className="object-cover object-[60%_center] sm:object-center"
      />
      {webglReady && !reducedMotion && (
        <div className="absolute inset-0">
          <Canvas
            dpr={[1, 1.5]}
            gl={{ antialias: false, alpha: true, powerPreference: "high-performance" }}
            frameloop="always"
          >
            <DepthPlane
              imageSrc={imageSrc}
              depthSrc={depthSrc}
              pointerRef={pointerRef}
              scrollRef={scrollRef}
              sceneIndex={sceneIndex}
              warmGlow={warmGlow}
              redPulse={redPulse}
            />
          </Canvas>
        </div>
      )}
    </div>
  );
}
