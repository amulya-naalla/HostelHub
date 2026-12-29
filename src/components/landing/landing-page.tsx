"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import localFont from "next/font/local";
import {
  UtensilsCrossed,
  QrCode,
  ShieldCheck,
  KeyRound,
  ChevronDown,
  Clock,
  ThumbsUp,
  CheckCircle2,
  CalendarCheck2,
} from "lucide-react";
import { DustOverlay, NightWindowPulse } from "./light-effects";
import { SosDemoButton } from "./sos-demo-button";
import { OverviewSection } from "./overview-section";
import type { StageSceneConfig, StageState } from "./depth-scene";

const CampusDepthStage = dynamic(
  () => import("./depth-scene").then((m) => m.CampusDepthStage),
  { ssr: false }
);

const bricolage = localFont({
  src: "../../app/fonts/bricolage-grotesque-700.woff2",
  weight: "700",
  variable: "--font-bricolage",
  display: "swap",
});

const instrument = localFont({
  src: "../../app/fonts/instrument-sans-var.woff2",
  weight: "400 700",
  variable: "--font-instrument",
  display: "swap",
});

const STOP_LABELS = ["Hero", "Complaints", "Mess", "Outpass", "Sports", "Safety"];
const FINAL_HOLD_VH = 0.4; // gentle hold on Safety before Overview rises from the bottom

interface LandingScene extends StageSceneConfig {
  id: string;
  textSide: "left" | "right";
}

const SCENES: LandingScene[] = [
  {
    id: "scene-hero",
    key: "hero",
    imageSrc: "/landing/hero.webp",
    depthSrc: "/landing/hero-depth.png",
    alt: "Curved hostel buildings on campus at dusk",
    warmGlow: 0.45,
    redPulse: 0,
    textSide: "left",
  },
  {
    id: "scene-complaints",
    key: "complaints",
    imageSrc: "/landing/complaints.webp",
    depthSrc: "/landing/complaints-depth.png",
    alt: "Sunlit hostel interior corridor with ceiling fans and study bay",
    warmGlow: 0,
    redPulse: 0,
    textSide: "right",
  },
  {
    id: "scene-mess",
    key: "mess",
    imageSrc: "/landing/mess.webp",
    depthSrc: "/landing/mess-depth.png",
    alt: "Bright modern campus dining and mess hall with wooden tables and serving counter",
    warmGlow: 0,
    redPulse: 0,
    textSide: "left",
  },
  {
    id: "scene-gate",
    key: "gate",
    imageSrc: "/landing/gate.webp",
    depthSrc: "/landing/gate-depth.png",
    alt: "Campus main gate arch with hostel blocks behind",
    warmGlow: 0.12,
    redPulse: 0,
    textSide: "right",
  },
  {
    id: "scene-sports",
    key: "sports",
    imageSrc: "/landing/sports.webp",
    depthSrc: "/landing/sports-depth.png",
    alt: "Sunlit concrete-and-timber indoor squash courts with glass viewing walls",
    warmGlow: 0,
    redPulse: 0,
    textSide: "left",
  },
  {
    id: "scene-night",
    key: "night",
    imageSrc: "/landing/night.webp",
    depthSrc: "/landing/night-depth.png",
    alt: "Hostel building at night with lit rooms and one glowing red window",
    warmGlow: 0.55,
    redPulse: 1,
    textSide: "left",
  },
];

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function LandingPage() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLElement | null>(null);
  const stickyStageRef = useRef<HTMLDivElement | null>(null);
  const fallbackStackRef = useRef<HTMLDivElement | null>(null);
  const bgLayerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scenePanelRefs = useRef<(HTMLElement | null)[]>([]);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scrimLeftRef = useRef<HTMLDivElement | null>(null);
  const scrimRightRef = useRef<HTMLDivElement | null>(null);
  const progressFillRef = useRef<HTMLDivElement | null>(null);
  const tourPillWrapRef = useRef<HTMLElement | null>(null);

  const renderNowRef = useRef<(() => void) | null>(null);
  const metricsRef = useRef<{ trackTop: number; stepPx: number; overviewTop: number }>({
    trackTop: 0,
    stepPx: 900,
    overviewTop: 99999,
  });
  const webglActiveRef = useRef(false);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const stageRef = useRef<StageState>({
    fromIdx: 0,
    toIdx: 0,
    fromX: 0,
    toX: 1.05,
    fromScale: 1.05,
    toScale: 1.05,
    scroll: 0.35,
    activeIdx: 0,
    paused: false,
  });

  const [activeScene, setActiveScene] = useState(0);
  const [headerLight, setHeaderLight] = useState(false);
  const [inOverview, setInOverview] = useState(false);
  const [scrolledHeader, setScrolledHeader] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [webglActive, setWebglActive] = useState(false);

  webglActiveRef.current = webglActive;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    const onMove = (e: PointerEvent) => {
      pointerRef.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointerRef.current.y = -(e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [reducedMotion]);

  // Hide the redundant <img> fallback stack while WebGL is actively compositing above it
  useEffect(() => {
    const stack = fallbackStackRef.current;
    if (!stack) return;
    stack.style.visibility = webglActive ? "hidden" : "visible";
  }, [webglActive]);

  // Single rAF-coalesced, zero-reflow sticky scroll driver.
  // Layout metrics are measured once on mount/resize; applyFrame performs pure math only
  // and synchronously calls renderNowRef so WebGL, scrims, and text stay in exact frame lock.
  useEffect(() => {
    const lastIdx = SCENES.length - 1;
    let lastActive = -1;
    let lastHeaderLight = false;
    let lastInOverview = false;
    let lastScrolledHeader = false;
    let raf = 0;

    const mainEl = trackRef.current;
    const overviewEl = document.getElementById("overview");

    const measure = () => {
      if (!mainEl) return;
      const scrollY = window.scrollY;
      const trackTop = mainEl.getBoundingClientRect().top + scrollY;
      const stepPx = Math.max(1, stickyStageRef.current?.offsetHeight || window.innerHeight);
      const overviewTop = overviewEl
        ? overviewEl.getBoundingClientRect().top + scrollY
        : trackTop + mainEl.offsetHeight;
      metricsRef.current = { trackTop, stepPx, overviewTop };
    };

    const setFallbackLayer = (idx: number, xPct: number, scale: number, opacity: number) => {
      const layer = bgLayerRefs.current[idx];
      if (!layer) return;
      layer.style.opacity = opacity.toFixed(3);
      layer.style.transform = `translate3d(${xPct.toFixed(2)}%, 0, 0) scale(${scale.toFixed(4)})`;
    };

    const setPanelState = (idx: number, opacity: number, xPx: number, cardY: number) => {
      const panel = scenePanelRefs.current[idx];
      if (panel) {
        const visible = opacity > 0.01;
        panel.style.opacity = opacity.toFixed(3);
        panel.style.visibility = visible ? "visible" : "hidden";
        panel.style.pointerEvents = opacity > 0.5 ? "auto" : "none";
        panel.style.transform = reducedMotion
          ? "none"
          : `translate3d(${xPx.toFixed(1)}px, 0, 0)`;
      }
      const card = cardRefs.current[idx];
      if (card) {
        card.style.transform = reducedMotion
          ? "none"
          : `translate3d(0, ${cardY.toFixed(1)}px, 0)`;
      }
    };

    const applyFrame = () => {
      raf = 0;
      const { trackTop, stepPx, overviewTop } = metricsRef.current;
      const scrollY = window.scrollY;
      const overviewRectTop = overviewTop - scrollY;

      const nextScrolled = scrollY > 40;
      if (nextScrolled !== lastScrolledHeader) {
        lastScrolledHeader = nextScrolled;
        setScrolledHeader(nextScrolled);
      }

      // Flip header to light only when #overview actually reaches the 64px header band
      const nextHeaderLight = overviewRectTop <= 64;
      if (nextHeaderLight !== lastHeaderLight) {
        lastHeaderLight = nextHeaderLight;
        setHeaderLight(nextHeaderLight);
      }

      // Hide tour pill cleanly right before #overview rises underneath it
      const nextInOverview = overviewRectTop <= 130;
      if (nextInOverview !== lastInOverview) {
        lastInOverview = nextInOverview;
        setInOverview(nextInOverview);
      }
      if (tourPillWrapRef.current) {
        const pillOpacity = smooth(110, 220, overviewRectTop);
        tourPillWrapRef.current.style.opacity = pillOpacity.toFixed(3);
        tourPillWrapRef.current.style.pointerEvents = pillOpacity > 0.25 ? "auto" : "none";
      }

      const backdropCovered = overviewRectTop <= 0;
      stageRef.current.paused = reducedMotion || backdropCovered;
      if (stickyStageRef.current) {
        stickyStageRef.current.style.visibility = backdropCovered ? "hidden" : "visible";
      }

      // Normalized scene progress s ∈ [0, lastIdx + FINAL_HOLD_VH]
      const rawS = Math.max(0, (scrollY - trackTop) / stepPx);
      const s = Math.min(lastIdx, rawS);
      const baseIdx = Math.min(lastIdx, Math.floor(s));
      const frac = s - baseIdx;

      const HOLD_END = 0.28;
      const SLIDE_END = 0.86;

      let active = baseIdx;
      let leftScrim = SCENES[baseIdx].textSide === "left" ? 1 : 0;

      if (baseIdx === lastIdx || frac <= HOLD_END) {
        // Hold phase: content stays locked dead-center at full opacity with subtle breathing zoom
        const holdP =
          baseIdx === lastIdx
            ? clamp01((rawS - lastIdx) / FINAL_HOLD_VH)
            : clamp01(frac / HOLD_END);
        const holdScale = reducedMotion ? 1 : lerp(1.05, 1.072, holdP);

        stageRef.current.fromIdx = baseIdx;
        stageRef.current.toIdx = baseIdx;
        stageRef.current.fromX = 0;
        stageRef.current.toX = 1.05;
        stageRef.current.fromScale = holdScale;
        stageRef.current.toScale = 1.05;
        stageRef.current.scroll = 0.25 + 0.5 * holdP;
        stageRef.current.activeIdx = baseIdx;

        SCENES.forEach((_, k) => {
          if (!webglActiveRef.current) {
            if (reducedMotion) {
              setFallbackLayer(k, 0, 1, k === baseIdx ? 1 : 0);
            } else {
              setFallbackLayer(
                k,
                k === baseIdx ? 0 : k < baseIdx ? -102 : 102,
                k === baseIdx ? holdScale : 1,
                1
              );
            }
          }
          const cardDrift = k === baseIdx ? lerp(8, -8, holdP) : 0;
          setPanelState(k, k === baseIdx ? 1 : 0, 0, cardDrift);
        });

        active = baseIdx;
        leftScrim = SCENES[baseIdx].textSide === "left" ? 1 : 0;
      } else if (frac >= SLIDE_END) {
        // Settled arrival at next scene before user hits exact stop offset
        const nextIdx = baseIdx + 1;
        const arriveP = clamp01((frac - SLIDE_END) / (1 - SLIDE_END));
        const holdScale = reducedMotion ? 1 : lerp(1.045, 1.05, arriveP);

        stageRef.current.fromIdx = nextIdx;
        stageRef.current.toIdx = nextIdx;
        stageRef.current.fromX = 0;
        stageRef.current.toX = 1.05;
        stageRef.current.fromScale = holdScale;
        stageRef.current.toScale = 1.05;
        stageRef.current.scroll = 0.25;
        stageRef.current.activeIdx = nextIdx;

        SCENES.forEach((_, k) => {
          if (!webglActiveRef.current) {
            if (reducedMotion) {
              setFallbackLayer(k, 0, 1, k === nextIdx ? 1 : 0);
            } else {
              setFallbackLayer(
                k,
                k === nextIdx ? 0 : k < nextIdx ? -102 : 102,
                k === nextIdx ? holdScale : 1,
                1
              );
            }
          }
          setPanelState(k, k === nextIdx ? 1 : 0, 0, k === nextIdx ? lerp(10, 8, arriveP) : 0);
        });

        active = nextIdx;
        leftScrim = SCENES[nextIdx].textSide === "left" ? 1 : 0;
      } else {
        // Fluid simultaneous camera pan between baseIdx -> baseIdx + 1
        const p = (frac - HOLD_END) / (SLIDE_END - HOLD_END); // 0..1
        const se = smooth(0, 1, p);
        const from = baseIdx;
        const to = baseIdx + 1;
        const outScale = reducedMotion ? 1 : lerp(1.072, 1.045, p);
        const inScale = reducedMotion ? 1 : lerp(1.045, 1.05, p);

        stageRef.current.fromIdx = from;
        stageRef.current.toIdx = to;
        stageRef.current.fromX = reducedMotion ? 0 : -se;
        stageRef.current.toX = reducedMotion ? 0 : 1 - se;
        stageRef.current.fromScale = outScale;
        stageRef.current.toScale = inScale;
        stageRef.current.scroll = 0.5;
        active = p >= 0.5 ? to : from;
        stageRef.current.activeIdx = active;

        const outT = smooth(0, 0.44, p);
        const inT = smooth(0.46, 0.96, p);

        SCENES.forEach((_, k) => {
          if (!webglActiveRef.current) {
            if (reducedMotion) {
              setFallbackLayer(k, 0, 1, k === from ? 1 - se : k === to ? se : 0);
            } else if (k === from) {
              setFallbackLayer(k, -100 * se, outScale, 1);
            } else if (k === to) {
              setFallbackLayer(k, 100 * (1 - se), inScale, 1);
            } else {
              setFallbackLayer(k, k < from ? -102 : 102, 1, 1);
            }
          }

          if (k === from) {
            setPanelState(k, 1 - outT, lerp(0, -40, outT), lerp(-8, -16, outT));
          } else if (k === to) {
            setPanelState(k, inT, lerp(40, 0, inT), lerp(16, 8, inT));
          } else {
            setPanelState(k, 0, 0, 0);
          }
        });

        const fromLeft = SCENES[from].textSide === "left" ? 1 : 0;
        const toLeft = SCENES[to].textSide === "left" ? 1 : 0;
        leftScrim = lerp(fromLeft, toLeft, smooth(0.25, 0.75, p));
      }

      if (scrimLeftRef.current) scrimLeftRef.current.style.opacity = leftScrim.toFixed(3);
      if (scrimRightRef.current) scrimRightRef.current.style.opacity = (1 - leftScrim).toFixed(3);

      // Draw WebGL frame synchronously inside this same rAF (0 frames of backdrop lag)
      renderNowRef.current?.();

      if (progressFillRef.current) {
        progressFillRef.current.style.transform = `scaleX(${clamp01(s / lastIdx).toFixed(4)})`;
      }

      if (lastActive !== active) {
        lastActive = active;
        setActiveScene(active);
      }
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(applyFrame);
    };

    const onResize = () => {
      measure();
      schedule();
    };

    measure();
    applyFrame();

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    if (ro && mainEl) ro.observe(mainEl);
    if (ro && overviewEl) ro.observe(overviewEl);

    if (document.fonts?.ready) {
      void document.fonts.ready.then(onResize);
    }

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });

    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", onResize);
    };
  }, [reducedMotion]);

  const scrollToScene = (idx: number) => {
    const { trackTop, stepPx } = metricsRef.current;
    window.scrollTo({
      top: Math.round(trackTop + idx * stepPx),
      behavior: reducedMotion ? "auto" : "smooth",
    });
  };

  const scrollToSectionId = (id: string) => {
    const idx = SCENES.findIndex((s) => s.id === id);
    if (idx !== -1) {
      scrollToScene(idx);
      return;
    }
    const el = document.getElementById(id);
    if (!el) return;
    window.scrollTo({
      top: Math.round(el.getBoundingClientRect().top + window.scrollY - 64),
      behavior: reducedMotion ? "auto" : "smooth",
    });
  };

  const trackHeightSvh = (SCENES.length + FINAL_HOLD_VH) * 100;

  return (
    <div
      ref={rootRef}
      className={`${bricolage.variable} ${instrument.variable} relative min-h-screen w-full overflow-x-clip bg-[#07090e] text-white selection:bg-[#a34427]/30`}
      style={{ fontFamily: "var(--font-instrument), system-ui, sans-serif" }}
    >
      {/* Dark top gradient behind the nav while over dark campus scenes */}
      {!headerLight && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-40 h-28 bg-gradient-to-b from-[rgba(8,10,18,0.85)] to-transparent"
        />
      )}

      {/* Minimal Fixed Top Header */}
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-colors duration-200 ${
          headerLight
            ? "border-b border-black/10 bg-[#f6f4ef]/95 text-[#14171f] backdrop-blur-md"
            : scrolledHeader
            ? "border-b border-white/10 bg-[#07090e]/75 text-white backdrop-blur-md"
            : "bg-transparent text-white"
        }`}
      >
        <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between px-4 sm:px-10 lg:px-14">
          <button
            type="button"
            onClick={() => scrollToScene(0)}
            className="shrink-0 text-base font-bold tracking-tight sm:text-lg"
            style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
          >
            HostelHub
          </button>

          <nav className="flex shrink-0 items-center gap-3 text-sm font-medium sm:gap-7">
            <button
              type="button"
              onClick={() => scrollToScene(1)}
              className="hidden transition hover:opacity-75 sm:inline-block"
            >
              A day in the hostel
            </button>
            <button
              type="button"
              onClick={() => scrollToSectionId("staff")}
              className="whitespace-nowrap transition hover:opacity-75"
            >
              For staff
            </button>
            <Link
              href="/login"
              className={`whitespace-nowrap rounded-[6px] px-3 py-1.5 font-semibold transition ${
                headerLight
                  ? "bg-[#14161D] text-white hover:bg-[#a34427]"
                  : "bg-[#14161D] text-white hover:bg-[#2a2e39]"
              }`}
            >
              Sign in
            </Link>
          </nav>
        </div>
      </header>

      {/* === STICKY SCROLL-DRIVEN 6-SCENE CAMPUS TOUR (zero empty dead zones) === */}
      <main
        ref={trackRef}
        id="story-sections"
        className="relative z-10 w-full [overflow-anchor:none]"
        style={{ height: `${trackHeightSvh}svh` }}
      >
        {/* Hash/scroll anchor markers positioned at each scene's settled hold */}
        {SCENES.map((sc, i) => (
          <div
            key={`anchor-${sc.key}`}
            id={sc.id}
            aria-hidden="true"
            className="pointer-events-none absolute left-0 h-px w-px"
            style={{ top: `${i * 100}svh` }}
          />
        ))}

        {/* Single sticky 100svh viewport stage holding backdrop, shader, scrims & anchored content */}
        <div
          ref={stickyStageRef}
          className="sticky top-0 h-[100svh] w-full overflow-hidden bg-[#07090e]"
        >
          {/* Preloaded <img> fallback stack (hidden while WebGL is active to save VRAM/paint) */}
          <div ref={fallbackStackRef} aria-hidden="true" className="pointer-events-none absolute inset-0">
            {SCENES.map((sc, idx) => (
              <div
                key={sc.key}
                ref={(el) => {
                  bgLayerRefs.current[idx] = el;
                }}
                className={`absolute inset-0 overflow-hidden ${
                  idx === 0 ? "opacity-100" : "opacity-0"
                }`}
              >
                <img
                  src={sc.imageSrc}
                  alt={sc.alt}
                  decoding={idx === 0 ? "sync" : "async"}
                  fetchPriority={idx === 0 ? "high" : "low"}
                  loading="eager"
                  className="h-full w-full object-cover object-[60%_center] sm:object-center"
                />
              </div>
            ))}
          </div>

          {/* Single shared WebGL depth-parallax stage synced inside the scroll rAF */}
          <CampusDepthStage
            scenes={SCENES}
            stageRef={stageRef}
            pointerRef={pointerRef}
            reducedMotion={reducedMotion}
            renderNowRef={renderNowRef}
            onWebglStatus={setWebglActive}
          />

          {/* Directional Gradient Scrims — synced directly in rAF with slide direction */}
          <div
            ref={scrimLeftRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden opacity-100 sm:block"
            style={{
              background:
                "linear-gradient(90deg, rgba(8,10,18,0.82) 0%, rgba(8,10,18,0.55) 32%, rgba(8,10,18,0.18) 52%, transparent 60%)",
            }}
          />
          <div
            ref={scrimRightRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden opacity-0 sm:block"
            style={{
              background:
                "linear-gradient(270deg, rgba(8,10,18,0.82) 0%, rgba(8,10,18,0.55) 32%, rgba(8,10,18,0.18) 52%, transparent 60%)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 sm:hidden"
            style={{
              background:
                "linear-gradient(0deg, rgba(8,10,18,0.88) 0%, rgba(8,10,18,0.58) 36%, rgba(8,10,18,0.18) 58%, transparent 72%), linear-gradient(180deg, rgba(8,10,18,0.38) 0%, transparent 28%)",
            }}
          />

          {/* Atmospheric Light Details */}
          <DustOverlay active={activeScene === 0 && !inOverview} reducedMotion={reducedMotion} />
          <NightWindowPulse
            active={SCENES[activeScene]?.key === "night" && !inOverview && !webglActive}
            reducedMotion={reducedMotion}
          />

          {/* === SCENE CONTENT PANELS (anchored inside viewport, slide cleanly with camera) === */}

          {/* Scene 0: Dusk Hero — Text LEFT */}
          <section
            ref={(el) => {
              scenePanelRefs.current[0] = el;
            }}
            aria-hidden={activeScene !== 0}
            className="absolute inset-0 z-10 flex flex-col justify-end px-5 pb-24 pt-20 will-change-transform sm:justify-center sm:px-10 sm:pb-20 lg:px-14"
          >
            <div className="mx-auto w-full max-w-[1440px]">
              <div className="max-w-xl space-y-5 sm:pt-8">
                <h1
                  className="text-[2.25rem] font-bold leading-[1.0] tracking-[-0.03em] text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.65)] sm:text-[4.25rem] lg:text-[4.85rem]"
                  style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
                >
                  Hostel life, in one place.
                </h1>
                <p className="max-w-md text-base leading-relaxed text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.7)]">
                  Complaints, mess, outpass, laundry, sports and safety for every hostel on campus.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/login"
                    className="inline-flex h-11 items-center justify-center rounded-[6px] bg-[#14161D] px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-[#2a2e39]"
                  >
                    Sign in
                  </Link>
                  <button
                    type="button"
                    onClick={() => scrollToScene(1)}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-[6px] bg-[#14161D]/95 px-5 text-sm font-medium text-white shadow-sm transition hover:bg-[#14161D]"
                  >
                    Walk through a day
                  </button>
                </div>
                <div className="pt-4 sm:pt-8">
                  <div className="h-px w-full max-w-sm bg-white/35" />
                  <div className="mt-2.5 flex max-w-sm items-center justify-between text-sm font-medium text-white">
                    <span>Campus living</span>
                    <span className="inline-flex items-center gap-1 text-white/75">
                      Scroll down <ChevronDown className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Scene 1: Corridor / Complaints — Light Card LEFT, Text RIGHT */}
          <section
            ref={(el) => {
              scenePanelRefs.current[1] = el;
            }}
            aria-hidden={activeScene !== 1}
            className="pointer-events-none invisible absolute inset-0 z-10 flex flex-col justify-end px-5 pb-20 pt-20 opacity-0 will-change-transform sm:justify-center sm:px-10 sm:py-24 lg:px-14"
          >
            <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-5 sm:gap-8 lg:grid-cols-12">
              <div
                ref={(el) => {
                  cardRefs.current[1] = el;
                }}
                className="order-2 will-change-transform lg:order-1 lg:col-span-5"
              >
                <div className="max-w-sm space-y-2.5 rounded-2xl bg-[rgba(251,250,248,0.96)] p-4 text-[#14161D] shadow-[0_20px_50px_rgba(0,0,0,0.30)] sm:space-y-3 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#F8E7E1] px-2.5 py-0.5 text-sm font-semibold text-[#9C3519]">
                      Electrical
                    </span>
                    <span className="inline-flex items-center gap-1 text-sm font-medium text-[#555B68]">
                      <Clock className="h-3.5 w-3.5" /> Escalates in 24h
                    </span>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-[#14161D]">Ceiling fan, 3rd floor</p>
                    <p className="mt-1 text-sm leading-relaxed text-[#3A3F4B] sm:text-base">
                      Acknowledged by maintenance and routed automatically with a shared status timeline.
                    </p>
                  </div>
                  <div className="flex items-center justify-between border-t border-black/10 pt-2.5 text-sm sm:pt-3">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#116A41]">
                      <CheckCircle2 className="h-4 w-4" /> Status: Ongoing
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#14161D] px-2.5 py-1 text-sm font-semibold text-white">
                      <ThumbsUp className="h-3.5 w-3.5" /> Upvote
                    </span>
                  </div>
                </div>
              </div>

              <div className="order-1 max-w-lg space-y-3 sm:space-y-5 lg:order-2 lg:col-span-6 lg:col-start-7 lg:ml-auto lg:text-right">
                <h2
                  className="text-[1.85rem] font-bold leading-[1.0] tracking-[-0.03em] text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.75)] sm:text-[3.85rem] lg:text-[4.4rem]"
                  style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
                >
                  Report the broken fan once.
                </h2>
                <p className="max-w-md text-sm leading-relaxed text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.8)] sm:text-base lg:ml-auto">
                  If someone already has, add your vote anonymously. Unanswered complaints escalate to the warden after 24 hours.
                </p>
                <div className="pt-1 sm:pt-4">
                  <div className="h-px w-full max-w-sm bg-white/40 lg:ml-auto" />
                  <p className="mt-2 text-sm font-medium text-white">10:00 am · Complaints</p>
                </div>
              </div>
            </div>
          </section>

          {/* Scene 2: Mess Dining Hall — Text LEFT, Light Card RIGHT */}
          <section
            ref={(el) => {
              scenePanelRefs.current[2] = el;
            }}
            aria-hidden={activeScene !== 2}
            className="pointer-events-none invisible absolute inset-0 z-10 flex flex-col justify-end px-5 pb-20 pt-20 opacity-0 will-change-transform sm:justify-center sm:px-10 sm:py-24 lg:px-14"
          >
            <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-5 sm:gap-8 lg:grid-cols-12">
              <div className="max-w-lg space-y-3 sm:space-y-5 lg:col-span-6">
                <h2
                  className="text-[1.85rem] font-bold leading-[1.0] tracking-[-0.03em] text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.75)] sm:text-[3.85rem] lg:text-[4.4rem]"
                  style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
                >
                  Meals planned without the guesswork.
                </h2>
                <p className="max-w-md text-sm leading-relaxed text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.8)] sm:text-base">
                  Pick a time slot, skip a meal before 9:00 PM IST the previous day, or pause your meals while away. Staff see live expected headcounts.
                </p>
                <div className="pt-1 sm:pt-4">
                  <div className="h-px w-full max-w-sm bg-white/40" />
                  <p className="mt-2 text-sm font-medium text-white">12:30 pm · Mess</p>
                </div>
              </div>

              <div
                ref={(el) => {
                  cardRefs.current[2] = el;
                }}
                className="will-change-transform lg:col-span-5 lg:col-start-8 lg:ml-auto lg:w-full lg:max-w-sm"
              >
                <div className="space-y-3 rounded-2xl bg-[rgba(251,250,248,0.96)] p-4 text-[#14161D] shadow-[0_20px_50px_rgba(0,0,0,0.30)] sm:space-y-3.5 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-lg font-bold text-[#14161D]">
                      <UtensilsCrossed className="h-5 w-5 text-[#a34427]" />
                      Today&apos;s Lunch
                    </span>
                    <span className="rounded-full bg-[#14161D] px-2.5 py-0.5 text-xs font-semibold text-white sm:text-sm">
                      Cutoff 9 PM IST
                    </span>
                  </div>
                  <p className="rounded-lg border border-black/8 bg-white p-2.5 text-sm leading-relaxed text-[#3A3F4B] sm:p-3 sm:text-base">
                    Rice, Dal Tadka, Paneer Butter Masala, Jeera Aloo, Chapati, Curd &amp; Salad.
                  </p>
                  <div className="grid grid-cols-3 gap-1.5 text-sm font-semibold">
                    <span className="rounded-md bg-[#14161D] py-1.5 text-center text-white">
                      Batch 1
                    </span>
                    <span className="rounded-md border border-black/12 bg-white py-1.5 text-center text-[#3A3F4B]">
                      Batch 2
                    </span>
                    <span className="rounded-md bg-[#F8E7E1] py-1.5 text-center text-[#9C3519]">
                      Skip meal
                    </span>
                  </div>
                  <p className="border-t border-black/10 pt-2 text-xs text-[#555B68] sm:pt-2.5 sm:text-sm">
                    Also includes weekly copy, trip pauses, meal feedback &amp; monthly mess selection.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Scene 3: Main Gate / Outpass — Light Card LEFT, Text RIGHT */}
          <section
            ref={(el) => {
              scenePanelRefs.current[3] = el;
            }}
            aria-hidden={activeScene !== 3}
            className="pointer-events-none invisible absolute inset-0 z-10 flex flex-col justify-end px-5 pb-20 pt-20 opacity-0 will-change-transform sm:justify-center sm:px-10 sm:py-24 lg:px-14"
          >
            <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-5 sm:gap-8 lg:grid-cols-12">
              <div
                ref={(el) => {
                  cardRefs.current[3] = el;
                }}
                className="order-2 will-change-transform lg:order-1 lg:col-span-5"
              >
                <div className="max-w-sm space-y-3 rounded-2xl bg-[rgba(251,250,248,0.96)] p-4 text-[#14161D] shadow-[0_20px_50px_rgba(0,0,0,0.30)] sm:space-y-3.5 sm:p-5">
                  <div>
                    <span className="rounded-full bg-[#E3F4EA] px-2.5 py-0.5 text-sm font-semibold text-[#116A41]">
                      Approved
                    </span>
                    <p className="mt-2 text-lg font-bold text-[#14161D]">Outpass approved</p>
                    <p className="mt-0.5 text-sm text-[#3A3F4B] sm:text-base">
                      Show your QR at the main gate.
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-t border-black/10 pt-3 text-xs text-[#3A3F4B] sm:text-sm">
                    <div className="flex flex-col gap-1 rounded-lg border border-black/8 bg-white p-2">
                      <KeyRound className="h-4 w-4 text-[#a34427]" />
                      <span className="font-semibold">Parent OTP</span>
                    </div>
                    <div className="flex flex-col gap-1 rounded-lg border border-black/8 bg-white p-2">
                      <ShieldCheck className="h-4 w-4 text-[#a34427]" />
                      <span className="font-semibold">Approval</span>
                    </div>
                    <div className="flex flex-col gap-1 rounded-lg border border-black/8 bg-white p-2">
                      <QrCode className="h-4 w-4 text-[#a34427]" />
                      <span className="font-semibold">QR scan</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="order-1 max-w-lg space-y-3 sm:space-y-5 lg:order-2 lg:col-span-6 lg:col-start-7 lg:ml-auto lg:text-right">
                <h2
                  className="text-[1.85rem] font-bold leading-[1.0] tracking-[-0.03em] text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.75)] sm:text-[3.85rem] lg:text-[4.4rem]"
                  style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
                >
                  Going home? The gate already knows.
                </h2>
                <p className="max-w-md text-sm leading-relaxed text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.8)] sm:text-base lg:ml-auto">
                  Your parent confirms by OTP, your warden approves, and security scans your single-use QR pass at exit and return.
                </p>
                <div className="pt-1 sm:pt-4">
                  <div className="h-px w-full max-w-sm bg-white/40 lg:ml-auto" />
                  <p className="mt-2 text-sm font-medium text-white">1:30 pm · Outpass</p>
                </div>
              </div>
            </div>
          </section>

          {/* Scene 4: Indoor Squash Courts / Sports Booking — Text LEFT, Light Card RIGHT */}
          <section
            ref={(el) => {
              scenePanelRefs.current[4] = el;
            }}
            aria-hidden={activeScene !== 4}
            className="pointer-events-none invisible absolute inset-0 z-10 flex flex-col justify-end px-5 pb-20 pt-20 opacity-0 will-change-transform sm:justify-center sm:px-10 sm:py-24 lg:px-14"
          >
            <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-5 sm:gap-8 lg:grid-cols-12">
              <div className="max-w-xl space-y-3 sm:space-y-5 lg:col-span-6">
                <h2
                  className="text-balance text-[1.85rem] font-bold leading-[1.0] tracking-[-0.03em] text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.75)] sm:text-[3.85rem] lg:text-[4.4rem]"
                  style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
                >
                  Book the court before you lace up.
                </h2>
                <p className="max-w-md text-sm leading-relaxed text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.8)] sm:text-base">
                  Reserve one-hour slots up to three days ahead across seven venues. Atomic locks prevent double-booking and issue a check-in code at the desk.
                </p>
                <div className="pt-1 sm:pt-4">
                  <div className="h-px w-full max-w-sm bg-white/40" />
                  <p className="mt-2 text-sm font-medium text-white">5:00 pm · Sports</p>
                </div>
              </div>

              <div
                ref={(el) => {
                  cardRefs.current[4] = el;
                }}
                className="will-change-transform lg:col-span-5 lg:col-start-8 lg:ml-auto lg:w-full lg:max-w-sm lg:self-end"
              >
                <div className="space-y-3 rounded-2xl bg-[rgba(251,250,248,0.96)] p-4 text-[#14161D] shadow-[0_20px_50px_rgba(0,0,0,0.30)] sm:space-y-3.5 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-lg font-bold text-[#14161D]">
                      <CalendarCheck2 className="h-5 w-5 text-[#a34427]" />
                      Squash · Court 1
                    </span>
                    <span className="rounded-full bg-[#E3F4EA] px-2.5 py-0.5 text-xs font-semibold text-[#116A41] sm:text-sm">
                      Open
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-sm font-semibold">
                    <span className="rounded-md bg-[#14161D] py-1.5 text-center text-white">
                      5:00 PM
                    </span>
                    <span className="rounded-md border border-black/12 bg-white py-1.5 text-center text-[#3A3F4B]">
                      6:00 PM
                    </span>
                    <span className="rounded-md border border-black/12 bg-white py-1.5 text-center text-[#3A3F4B]">
                      7:00 PM
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#3A3F4B] sm:text-sm">
                    Squash, Table Tennis, Cricket, Football, Volleyball, Swimming Pool &amp; Gym.
                  </p>
                  <p className="flex items-center justify-between border-t border-black/10 pt-2 text-xs text-[#555B68] sm:pt-2.5 sm:text-sm">
                    <span>Up to 3 days ahead</span>
                    <span className="font-semibold text-[#14161D]">Check-in code</span>
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Scene 5: Night Facade — Text LEFT */}
          <section
            ref={(el) => {
              scenePanelRefs.current[5] = el;
            }}
            aria-hidden={activeScene !== 5}
            className="pointer-events-none invisible absolute inset-0 z-10 flex flex-col justify-end px-5 pb-24 pt-20 opacity-0 will-change-transform sm:justify-center sm:px-10 sm:py-24 lg:px-14"
          >
            <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="max-w-lg space-y-5 lg:col-span-6">
                <h2
                  className="text-[1.85rem] font-bold leading-[1.0] tracking-[-0.03em] text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.75)] sm:text-[3.85rem] lg:text-[4.4rem]"
                  style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
                >
                  At night, hold for two seconds.
                </h2>
                <p className="max-w-md text-sm leading-relaxed text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.8)] sm:text-base">
                  Your warden and security are alerted immediately. In danger, also call 112.
                </p>
                <div className="pt-1">
                  <SosDemoButton />
                </div>
                <div className="pt-2 sm:pt-4">
                  <div className="h-px w-full max-w-sm bg-white/40" />
                  <p className="mt-2.5 text-sm font-medium text-white">11:45 pm · Safety</p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* BRIGHT EDITORIAL OVERVIEW SECTION (Static warm alabaster, rises smoothly over sticky stage) */}
      <OverviewSection />

      {/* Slim tour progress bar with clickable stop names (all 6 fit cleanly on 360px) */}
      <nav
        ref={tourPillWrapRef}
        aria-label="Campus tour stops"
        className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-2 sm:px-4"
      >
        <div className="relative max-w-full overflow-hidden rounded-full border border-white/10 bg-[#0b0e14]/85 shadow-lg backdrop-blur-md">
          <div
            ref={progressFillRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-white/60 will-change-transform"
          />
          <div className="flex items-center gap-0 overflow-x-auto px-1 py-1 sm:gap-1 sm:px-2 sm:py-1.5">
            {SCENES.map((sc, i) => (
              <button
                key={sc.key}
                type="button"
                onClick={() => scrollToScene(i)}
                className={`relative shrink-0 whitespace-nowrap rounded-full px-2 py-1.5 text-[11px] font-medium tracking-[-0.01em] transition sm:px-4 sm:text-sm sm:tracking-normal ${
                  activeScene === i ? "bg-white/15 text-white" : "text-white/65 hover:text-white"
                }`}
              >
                {STOP_LABELS[i]}
              </button>
            ))}
          </div>
        </div>
      </nav>
    </div>
  );
}
