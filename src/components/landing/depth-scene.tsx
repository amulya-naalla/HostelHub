"use client";

import { memo, useEffect, useRef } from "react";

export interface StageSceneConfig {
  key: string;
  imageSrc: string;
  depthSrc: string;
  alt: string;
  warmGlow: number;
  redPulse: number;
}

export interface StageState {
  fromIdx: number;
  toIdx: number;
  fromY: number; // viewport heights (-1..1), + moves UP
  toY: number; // viewport heights (-1..1), + moves UP
  fromScale: number;
  toScale: number;
  scroll: number; // 0..1 gentle vertical depth shift
  activeIdx: number;
  paused: boolean;
}

const VERTEX_SHADER = `
  attribute vec2 aPos;
  attribute vec2 aUv;
  uniform float uOffsetY;
  varying vec2 vUv;
  void main() {
    vUv = aUv;
    gl_Position = vec4(aPos.x, aPos.y + uOffsetY * 2.0, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;
  uniform sampler2D uColor;
  uniform sampler2D uDepth;
  uniform vec2 uPointer;
  uniform vec2 uResolution;
  uniform float uImageAspect;
  uniform float uScale;
  uniform float uScroll;
  uniform float uWarmGlow;
  uniform float uRedPulse;
  uniform float uTime;
  varying vec2 vUv;

  vec2 coverUv(vec2 uv, float viewAspect, float imgAspect) {
    vec2 outUv = uv;
    if (viewAspect > imgAspect) {
      float s = imgAspect / viewAspect;
      outUv.y = (uv.y - 0.5) * s + 0.5;
    } else {
      float s = viewAspect / imgAspect;
      float bias = min(0.06, max(0.0, 0.5 * (1.0 - s)));
      outUv.x = (uv.x - 0.5) * s + 0.5 + bias;
    }
    return outUv;
  }

  void main() {
    float viewAspect = uResolution.x / max(uResolution.y, 1.0);
    float effectiveScale = max(1.045, uScale);
    vec2 baseUv = (vUv - 0.5) / effectiveScale + 0.5;
    vec2 uv = coverUv(baseUv, viewAspect, uImageAspect);

    float depth = texture2D(uDepth, clamp(uv, 0.002, 0.998)).r;

    vec2 shift = uPointer * (depth - 0.35) * 0.016;
    shift.y += (uScroll - 0.5) * (depth - 0.32) * 0.014;

    vec2 pUv = clamp(uv + shift, 0.002, 0.998);
    vec3 col = texture2D(uColor, pUv).rgb;

    if (uWarmGlow > 0.01) {
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      float winMask = smoothstep(0.55, 0.92, lum);
      float twinkle = 0.86 + 0.14 * sin(uTime * 1.45 + floor(pUv.x * 24.0) * 3.1 + floor(pUv.y * 14.0) * 5.7);
      col += vec3(0.14, 0.09, 0.03) * winMask * twinkle * uWarmGlow;
    }

    if (uRedPulse > 0.01) {
      vec2 wPos = vec2(0.618, 0.592);
      vec2 d = (pUv - wPos) * vec2(1.4, 1.0);
      float halo = exp(-dot(d, d) * 46.0);
      float pulse = 0.55 + 0.45 * sin(uTime * 2.5);
      col += vec3(0.79, 0.16, 0.18) * halo * pulse * uRedPulse * 0.85;
    }

    // Screen-space vignette prevents a dark sliding seam where two planes meet
    vec2 screenUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
    vec2 vg = screenUv - 0.5;
    col *= 1.0 - dot(vg, vg) * 0.18;

    gl_FragColor = vec4(col, 1.0);
  }
`;

interface LoadedEntry {
  colorTex: WebGLTexture | null;
  depthTex: WebGLTexture | null;
  aspect: number;
  ready: boolean;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) resolve(img);
      else reject(new Error(`Empty image: ${src}`));
    };
    img.onerror = () => reject(new Error(`Failed to load: ${src}`));
    img.src = src;
  });
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn("[CampusDepthStage] shader compile error:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function uploadTexture(gl: WebGLRenderingContext, img: HTMLImageElement): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  return tex;
}

/**
 * Single lightweight vanilla WebGL depth-parallax stage for all 5 campus scenes.
 * Avoids React Three Fiber reconciler / StrictMode black-frame issues, checks
 * shader compilation + first-frame pixel output, and leaves the instant <img>
 * stack visible if WebGL is unavailable, still loading, or reports any error.
 */
export const CampusDepthStage = memo(function CampusDepthStage({
  scenes,
  stageRef,
  pointerRef,
  reducedMotion,
  renderNowRef,
  onWebglStatus,
}: {
  scenes: StageSceneConfig[];
  stageRef: React.MutableRefObject<StageState>;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  reducedMotion: boolean;
  renderNowRef?: React.MutableRefObject<(() => void) | null>;
  onWebglStatus?: (active: boolean) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const statusCbRef = useRef(onWebglStatus);
  statusCbRef.current = onWebglStatus;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.style.opacity = "0";

    if (reducedMotion) {
      statusCbRef.current?.(false);
      return;
    }

    const gl =
      canvas.getContext("webgl", {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        powerPreference: "high-performance",
      }) ||
      (canvas.getContext("experimental-webgl", {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
      }) as WebGLRenderingContext | null);

    if (!gl) {
      statusCbRef.current?.(false);
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      statusCbRef.current?.(false);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      statusCbRef.current?.(false);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("[CampusDepthStage] program link error:", gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      statusCbRef.current?.(false);
      return;
    }
    gl.useProgram(program);

    // Fullscreen quad: x, y, u, v (TRIANGLE_STRIP)
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 0, 0, 1, -1, 1, 0, -1, 1, 0, 1, 1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    const aPos = gl.getAttribLocation(program, "aPos");
    const aUv = gl.getAttribLocation(program, "aUv");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8);

    const loc = {
      uOffsetY: gl.getUniformLocation(program, "uOffsetY"),
      uColor: gl.getUniformLocation(program, "uColor"),
      uDepth: gl.getUniformLocation(program, "uDepth"),
      uPointer: gl.getUniformLocation(program, "uPointer"),
      uResolution: gl.getUniformLocation(program, "uResolution"),
      uImageAspect: gl.getUniformLocation(program, "uImageAspect"),
      uScale: gl.getUniformLocation(program, "uScale"),
      uScroll: gl.getUniformLocation(program, "uScroll"),
      uWarmGlow: gl.getUniformLocation(program, "uWarmGlow"),
      uRedPulse: gl.getUniformLocation(program, "uRedPulse"),
      uTime: gl.getUniformLocation(program, "uTime"),
    };

    const entries: LoadedEntry[] = scenes.map(() => ({
      colorTex: null,
      depthTex: null,
      aspect: 1.6,
      ready: false,
    }));

    let cssW = window.innerWidth;
    let cssH = window.innerHeight;
    let bufW = 1;
    let bufH = 1;
    const resize = () => {
      const parent = canvas.parentElement;
      cssW = Math.max(1, parent?.clientWidth || document.documentElement.clientWidth);
      cssH = Math.max(1, parent?.clientHeight || window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      bufW = Math.round(cssW * dpr);
      bufH = Math.round(cssH * dpr);
      if (canvas.width !== bufW || canvas.height !== bufH) {
        canvas.width = bufW;
        canvas.height = bufH;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();

    let cancelled = false;
    let failed = false;
    let verified = false;
    let showing = false;
    let smoothedPx = 0;
    let smoothedPy = 0;
    let smoothedScroll = 0.5;
    let elapsed = 0;
    let lastNow = performance.now();
    let raf = 0;
    let needsDraw = true;

    const disableStage = () => {
      failed = true;
      showing = false;
      canvas.style.opacity = "0";
      if (renderNowRef) renderNowRef.current = null;
      statusCbRef.current?.(false);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      disableStage();
    };
    canvas.addEventListener("webglcontextlost", onContextLost);

    const drawPlane = (idx: number, offsetY: number, scale: number): boolean => {
      const entry = entries[idx];
      const sc = scenes[idx];
      if (!entry?.ready || !entry.colorTex || !entry.depthTex || !sc) return false;
      if (Math.abs(offsetY) >= 1.02) return true;

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, entry.colorTex);
      gl.uniform1i(loc.uColor, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, entry.depthTex);
      gl.uniform1i(loc.uDepth, 1);

      gl.uniform1f(loc.uOffsetY, offsetY);
      gl.uniform2f(loc.uPointer, smoothedPx, smoothedPy);
      gl.uniform2f(loc.uResolution, bufW, bufH);
      gl.uniform1f(loc.uImageAspect, entry.aspect);
      gl.uniform1f(loc.uScale, scale);
      gl.uniform1f(loc.uScroll, smoothedScroll);
      gl.uniform1f(loc.uWarmGlow, sc.warmGlow);
      gl.uniform1f(loc.uRedPulse, sc.redPulse);
      gl.uniform1f(loc.uTime, elapsed);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return true;
    };

    const verifyFirstDraw = (): boolean => {
      const err = gl.getError();
      if (err !== gl.NO_ERROR) {
        console.warn("[CampusDepthStage] WebGL error, falling back to <img>:", err);
        return false;
      }
      // Sample 3 horizontal points once on the very first draw to guarantee non-black output
      const px = new Uint8Array(4);
      const y = Math.floor(canvas.height * 0.5);
      for (const fx of [0.25, 0.5, 0.75]) {
        const x = Math.floor(canvas.width * fx);
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        if (px[3] > 200 && px[0] + px[1] + px[2] > 12) return true;
      }
      console.warn("[CampusDepthStage] first frame appeared black, falling back to <img>");
      return false;
    };

    const drawFrame = (dt: number) => {
      if (cancelled || failed || document.hidden || stageRef.current.paused) return false;

      const st = stageRef.current;
      const k = 1 - Math.exp(-dt * 10.0);
      const pxDiff = pointerRef.current.x - smoothedPx;
      const pyDiff = pointerRef.current.y - smoothedPy;
      const scDiff = st.scroll - smoothedScroll;
      smoothedPx += pxDiff * k;
      smoothedPy += pyDiff * k;
      smoothedScroll += scDiff * k;

      const needB = st.toIdx !== st.fromIdx;
      const aReady = entries[st.fromIdx]?.ready ?? false;
      const bReady = needB ? (entries[st.toIdx]?.ready ?? false) : true;

      if (!aReady || !bReady) {
        if (showing) {
          showing = false;
          canvas.style.opacity = "0";
        }
        return false;
      }

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const okA = drawPlane(st.fromIdx, st.fromY, st.fromScale);
      const okB = needB ? drawPlane(st.toIdx, st.toY, st.toScale) : true;

      if (!okA || !okB) {
        if (showing) {
          showing = false;
          canvas.style.opacity = "0";
        }
        return false;
      }

      if (!verified) {
        verified = verifyFirstDraw();
        if (!verified) {
          disableStage();
          return false;
        }
        statusCbRef.current?.(true);
      }

      if (!showing) {
        showing = true;
        canvas.style.opacity = "1";
      }

      const activeA = scenes[st.fromIdx];
      const activeB = needB ? scenes[st.toIdx] : null;
      const hasAmbientAnim =
        (activeA && (activeA.warmGlow > 0.01 || activeA.redPulse > 0.01)) ||
        (activeB && (activeB.warmGlow > 0.01 || activeB.redPulse > 0.01));
      const stillSettling =
        Math.abs(pxDiff) > 0.0015 || Math.abs(pyDiff) > 0.0015 || Math.abs(scDiff) > 0.0015;

      return Boolean(hasAmbientAnim || stillSettling);
    };

    const tick = (now: number) => {
      raf = 0;
      if (cancelled || failed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      elapsed += dt;
      needsDraw = false;
      const keepGoing = drawFrame(dt);
      if (keepGoing) {
        raf = requestAnimationFrame(tick);
      }
    };

    const wake = () => {
      if (cancelled || failed) return;
      needsDraw = true;
      if (!raf) {
        lastNow = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };

    // Allows scroll driver to render WebGL synchronously inside its own rAF frame (0-frame lag)
    const renderSync = () => {
      if (cancelled || failed || document.hidden || stageRef.current.paused) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      elapsed += dt;
      const keepGoing = drawFrame(dt);
      if (keepGoing && !raf) {
        raf = requestAnimationFrame(tick);
      } else if (!keepGoing && raf && !needsDraw) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    if (renderNowRef) renderNowRef.current = renderSync;

    const loadScene = async (idx: number) => {
      const sc = scenes[idx];
      const entry = entries[idx];
      if (!sc || !entry || entry.ready || cancelled || failed) return;
      try {
        const [colorImg, depthImg] = await Promise.all([
          loadImageElement(sc.imageSrc),
          loadImageElement(sc.depthSrc),
        ]);
        if (cancelled || failed) return;

        const colorTex = uploadTexture(gl, colorImg);
        const depthTex = uploadTexture(gl, depthImg);
        if (!colorTex || !depthTex) {
          if (colorTex) gl.deleteTexture(colorTex);
          if (depthTex) gl.deleteTexture(depthTex);
          return;
        }
        entry.colorTex = colorTex;
        entry.depthTex = depthTex;
        entry.aspect = colorImg.naturalWidth / colorImg.naturalHeight;
        entry.ready = true;
        wake();
      } catch (err) {
        console.warn("[CampusDepthStage] texture load failed, using <img>:", err);
      }
    };

    const onResize = () => {
      resize();
      renderSync();
    };
    const onPointerWake = () => wake();

    const initialIdx = Math.max(0, Math.min(scenes.length - 1, stageRef.current.activeIdx || 0));
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    void loadScene(initialIdx).then(() => {
      if (cancelled || failed) return;
      idleTimer = setTimeout(() => {
        for (let i = 0; i < scenes.length; i++) {
          if (i !== initialIdx) void loadScene(i);
        }
      }, 40);
    });

    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pointermove", onPointerWake, { passive: true });
    document.addEventListener("visibilitychange", onPointerWake);
    wake();

    return () => {
      cancelled = true;
      if (idleTimer) clearTimeout(idleTimer);
      if (raf) cancelAnimationFrame(raf);
      if (renderNowRef) renderNowRef.current = null;
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerWake);
      document.removeEventListener("visibilitychange", onPointerWake);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.style.opacity = "0";
      entries.forEach((e) => {
        if (e.colorTex) gl.deleteTexture(e.colorTex);
        if (e.depthTex) gl.deleteTexture(e.depthTex);
      });
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [scenes, stageRef, pointerRef, reducedMotion, renderNowRef]);

  if (reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
    />
  );
});
