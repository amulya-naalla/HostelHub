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

const STOP_LABELS = ["Hero", "Complaints", "Mess", "Outpass", "Safety"];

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
  const bgLayerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const scrimLeftRef = useRef<HTMLDivElement | null>(null);
  const scrimRightRef = useRef<HTMLDivElement | null>(null);
  const progressFillRef = useRef<HTMLDivElement | null>(null);

  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const stageRef = useRef<StageState>({
    fromIdx: 0,
    toIdx: 0,
    fromX: 0,
    toX: 1.05,
    fromScale: 1.06,
    toScale: 1.06,
    scroll: 0.35,
    activeIdx: 0,
    paused: false,
  });

  const [activeScene, setActiveScene] = useState(0);
  const [inOverview, setInOverview] = useState(false);
  const [scrolledHeader, setScrolledHeader] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [webglActive, setWebglActive] = useState(false);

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

  // Single rAF-coalesced scroll driver: one source of truth for camera, fallback
  // layers, directional scrims, progress bar, and each scene's content visibility.
  useEffect(() => {
    type Seg = { kind: "hold" | "leg"; idx: number; start: number; end: number };
    let segs: Seg[] = [];
    let trackTop = 0;
    let progressDenom = 1;
    let contentEls: (HTMLElement | null)[] = [];
    let cardEls: (HTMLElement | null)[] = [];

    let lastActive = -1;
    let lastInOverview = false;
    let lastScrolledHeader = false;
    let raf = 0;

    const mainEl = document.getElementById("story-sections");
    const overviewEl = document.getElementById("overview");
    const legs = Array.from(document.querySelectorAll<HTMLElement>(".tour-leg"));

    const measure = () => {
      if (!mainEl) return;
      trackTop = mainEl.getBoundingClientRect().top + window.scrollY;
      segs = [];
      contentEls = SCENES.map(
        (sc) => document.getElementById(sc.id)?.querySelector<HTMLElement>(".hold-content") ?? null
      );
      cardEls = SCENES.map(
        (sc) => document.getElementById(sc.id)?.querySelector<HTMLElement>(".parallax-card") ?? null
      );

      let cursor = 0;
      SCENES.forEach((sc, i) => {
        const hold = document.getElementById(sc.id);
        if (!hold) return;
        const holdH = hold.offsetHeight;
        segs.push({ kind: "hold", idx: i, start: cursor, end: cursor + holdH });
        cursor += holdH;

        const leg = legs[i];
        if (leg && i < SCENES.length - 1) {
          const legH = leg.offsetHeight || window.innerHeight * 0.38;
          segs.push({ kind: "leg", idx: i, start: cursor, end: cursor + legH });
          cursor += legH;
        }
      });

      const lastSeg = segs[segs.length - 1];
      progressDenom = Math.max(1, lastSeg ? lastSeg.start : 1);
    };

    const setFallbackLayer = (idx: number, xPct: number, scale: number, opacity: number) => {
      const layer = bgLayerRefs.current[idx];
      if (!layer) return;
      layer.style.opacity = opacity.toFixed(3);
      layer.style.transform = `translate3d(${xPct.toFixed(2)}%, 0, 0) scale(${scale.toFixed(4)})`;
    };

    const setContentState = (idx: number, opacity: number, yPx: number) => {
      const el = contentEls[idx];
      if (!el) return;
      el.style.opacity = opacity.toFixed(3);
      el.style.transform = reducedMotion ? "none" : `translate3d(0, ${yPx.toFixed(1)}px, 0)`;
    };

    const applyFrame = () => {
      raf = 0;
      if (!segs.length) return;

      const scrollY = window.scrollY;
      const pos = Math.max(0, scrollY - trackTop);

      const nextScrolled = scrollY > 40;
      if (nextScrolled !== lastScrolledHeader) {
        lastScrolledHeader = nextScrolled;
        setScrolledHeader(nextScrolled);
      }

      const nextOverview = overviewEl
        ? overviewEl.getBoundingClientRect().top <= window.innerHeight * 0.65
        : false;
      const backdropCovered = overviewEl
        ? overviewEl.getBoundingClientRect().top <= 0
        : false;
      if (nextOverview !== lastInOverview) {
        lastInOverview = nextOverview;
        setInOverview(nextOverview);
      }
      stageRef.current.paused = reducedMotion || backdropCovered;
      if (backdropRef.current) {
        backdropRef.current.style.visibility = backdropCovered ? "hidden" : "visible";
      }

      let seg = segs[segs.length - 1];
      for (const s of segs) {
        if (pos < s.end) {
          seg = s;
          break;
        }
      }

      let active = seg.idx;
      let leftScrim = 1;

      if (seg.kind === "hold") {
        const p = clamp01((pos - seg.start) / Math.max(1, seg.end - seg.start));
        const idx = seg.idx;
        const holdScale = reducedMotion ? 1 : lerp(1.06, 1.1, p);

        stageRef.current.fromIdx = idx;
        stageRef.current.toIdx = idx;
        stageRef.current.fromX = 0;
        stageRef.current.toX = 1.05;
        stageRef.current.fromScale = holdScale;
        stageRef.current.toScale = 1.06;
        stageRef.current.scroll = 0.25 + 0.5 * p;
        stageRef.current.activeIdx = idx;

        SCENES.forEach((_, k) => {
          if (reducedMotion) {
            setFallbackLayer(k, 0, 1, k === idx ? 1 : 0);
          } else {
            setFallbackLayer(k, k === idx ? 0 : k < idx ? -102 : 102, k === idx ? holdScale : 1, 1);
          }
          // Every stop stays fully visible for its entire hold (including nav pill clicks!)
          setContentState(k, k === idx ? 1 : 0, 0);
          const card = cardEls[k];
          if (card) {
            card.style.transform =
              !reducedMotion && k === idx
                ? `translate3d(0, ${lerp(14, -14, p).toFixed(1)}px, 0)`
                : "translate3d(0, 0, 0)";
          }
        });

        active = idx;
        leftScrim = SCENES[idx].textSide === "left" ? 1 : 0;
      } else {
        const p = clamp01((pos - seg.start) / Math.max(1, seg.end - seg.start));
        const from = seg.idx;
        const to = seg.idx + 1;
        const se = smooth(0.08, 0.92, p);
        const outScale = reducedMotion ? 1 : lerp(1.1, 1.045, p);
        const inScale = reducedMotion ? 1 : lerp(1.045, 1.06, p);

        stageRef.current.fromIdx = from;
        stageRef.current.toIdx = to;
        stageRef.current.fromX = reducedMotion ? 0 : -se;
        stageRef.current.toX = reducedMotion ? 0 : 1 - se;
        stageRef.current.fromScale = outScale;
        stageRef.current.toScale = inScale;
        stageRef.current.scroll = 0.5;
        active = p >= 0.45 ? to : from;
        stageRef.current.activeIdx = active;

        SCENES.forEach((_, k) => {
          if (reducedMotion) {
            const fade = smooth(0, 1, p);
            setFallbackLayer(k, 0, 1, k === from ? 1 - fade : k === to ? fade : 0);
          } else if (k === from) {
            setFallbackLayer(k, -100 * se, outScale, 1);
          } else if (k === to) {
            setFallbackLayer(k, 100 * (1 - se), inScale, 1);
          } else {
            setFallbackLayer(k, k < from ? -102 : 102, 1, 1);
          }

          // Outgoing fades cleanly as it departs; incoming is ALREADY visible
          // as soon as its tab highlights and hits full opacity before arrival!
          if (k === from) {
            const outOp = 1 - smooth(0, 0.34, p);
            setContentState(k, outOp, lerp(0, -16, smooth(0, 0.34, p)));
          } else if (k === to) {
            const inT = smooth(0.32, 0.72, p);
            setContentState(k, inT, lerp(20, 0, inT));
            const card = cardEls[k];
            if (card && !reducedMotion) {
              card.style.transform = `translate3d(0, ${lerp(24, 14, inT).toFixed(1)}px, 0)`;
            }
          } else {
            setContentState(k, 0, 0);
          }
        });

        const fromLeft = SCENES[from].textSide === "left" ? 1 : 0;
        const toLeft = SCENES[to].textSide === "left" ? 1 : 0;
        leftScrim = lerp(fromLeft, toLeft, smooth(0.25, 0.75, p));
      }

      if (scrimLeftRef.current) scrimLeftRef.current.style.opacity = leftScrim.toFixed(3);
      if (scrimRightRef.current) scrimRightRef.current.style.opacity = (1 - leftScrim).toFixed(3);

      if (lastActive !== active) {
        lastActive = active;
        setActiveScene(active);
      }

      if (progressFillRef.current) {
        progressFillRef.current.style.transform = `scaleX(${clamp01(pos / progressDenom).toFixed(4)})`;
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

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });

    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", onResize);
    };
  }, [reducedMotion]);

  const scrollToId = (id: string) => {
    document.getElementById(id)?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "start",
    });
  };

  return (
    <div
      ref={rootRef}
      className={`${bricolage.variable} ${instrument.variable} relative min-h-screen w-full overflow-x-clip bg-[#07090e] text-white selection:bg-[#a34427]/30`}
      style={{ fontFamily: "var(--font-instrument), system-ui, sans-serif" }}
    >
      {/* FIXED ARCHITECTURAL BACKDROP — single shared WebGL stage over instant CSS fallback images */}
      <div
        ref={backdropRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#07090e]"
      >
        {/* Lightweight preloaded <img> stack serves as instant first paint & non-WebGL fallback */}
        {SCENES.map((sc, idx) => (
          <div
            key={sc.key}
            ref={(el) => {
              bgLayerRefs.current[idx] = el;
            }}
            className={`absolute inset-0 overflow-hidden will-change-transform ${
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

        {/* Single shared WebGL depth-parallax stage (replaces 3 separate Canvas loops) */}
        <CampusDepthStage
          scenes={SCENES}
          stageRef={stageRef}
          pointerRef={pointerRef}
          reducedMotion={reducedMotion}
          onWebglStatus={setWebglActive}
        />

        {/* Directional Gradient Scrims — synced directly in rAF with slide direction */}
        <div
          ref={scrimLeftRef}
          className="absolute inset-0 hidden opacity-100 sm:block"
          style={{
            background:
              "linear-gradient(90deg, rgba(8,10,18,0.82) 0%, rgba(8,10,18,0.55) 32%, rgba(8,10,18,0.18) 52%, transparent 60%)",
          }}
        />
        <div
          ref={scrimRightRef}
          className="absolute inset-0 hidden opacity-0 sm:block"
          style={{
            background:
              "linear-gradient(270deg, rgba(8,10,18,0.82) 0%, rgba(8,10,18,0.55) 32%, rgba(8,10,18,0.18) 52%, transparent 60%)",
          }}
        />
        <div
          className="absolute inset-0 sm:hidden"
          style={{
            background:
              "linear-gradient(0deg, rgba(8,10,18,0.88) 0%, rgba(8,10,18,0.55) 30%, rgba(8,10,18,0.12) 52%, transparent 62%), linear-gradient(180deg, rgba(8,10,18,0.35) 0%, transparent 30%)",
          }}
        />
      </div>

      {/* Atmospheric Light Details */}
      <DustOverlay active={activeScene === 0 && !inOverview} reducedMotion={reducedMotion} />
      <NightWindowPulse
        active={activeScene === 4 && !inOverview && !webglActive}
        reducedMotion={reducedMotion}
      />

      {/* Dark top gradient behind the nav so it always reads over photos */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-40 h-28 bg-gradient-to-b from-[rgba(8,10,18,0.85)] to-transparent"
      />

      {/* Minimal Fixed Top Header */}
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
          inOverview
            ? "border-b border-black/10 bg-[#f6f4ef]/95 text-[#14171f] backdrop-blur-md"
            : scrolledHeader
            ? "border-b border-white/10 bg-[#07090e]/75 text-white backdrop-blur-md"
            : "bg-transparent text-white"
        }`}
      >
        <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between px-4 sm:px-10 lg:px-14">
          <button
            type="button"
            onClick={() => scrollToId("scene-hero")}
            className="shrink-0 text-base font-bold tracking-tight sm:text-lg"
            style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
          >
            HostelHub
          </button>

          <nav className="flex shrink-0 items-center gap-3 text-sm font-medium sm:gap-7">
            <button
              type="button"
              onClick={() => scrollToId("scene-complaints")}
              className="hidden transition hover:opacity-75 sm:inline-block"
            >
              A day in the hostel
            </button>
            <button
              type="button"
              onClick={() => scrollToId("staff")}
              className="whitespace-nowrap transition hover:opacity-75"
            >
              For staff
            </button>
            <Link
              href="/login"
              className={`whitespace-nowrap rounded-[6px] px-3 py-1.5 font-semibold transition ${
                inOverview
                  ? "bg-[#14161D] text-white hover:bg-[#a34427]"
                  : "bg-[#14161D] text-white hover:bg-[#2a2e39]"
              }`}
            >
              Sign in
            </Link>
          </nav>
        </div>
      </header>

      {/* === 5 VERTICALLY SCROLLING STORY SCENES (Alternating Left <-> Right) === */}
      <main id="story-sections" className="relative z-10">
        {/* Scene 1: Dusk Hero — Text LEFT */}
        <section
          id="scene-hero"
          className="flex min-h-[100svh] flex-col justify-end px-5 pb-24 pt-24 sm:justify-center sm:px-10 sm:pb-20 lg:px-14"
        >
          <div className="hold-content mx-auto w-full max-w-[1440px] will-change-transform">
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
                  onClick={() => scrollToId("scene-complaints")}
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

        {/* Camera-travel leg: hero -> complaints */}
        <div className="tour-leg h-[38svh]" aria-hidden="true" />

        {/* Scene 2: Corridor / Complaints — Light Card LEFT, Text RIGHT */}
        <section
          id="scene-complaints"
          className="flex min-h-[100svh] flex-col justify-end px-5 pb-28 pt-24 sm:justify-center sm:px-10 sm:py-24 lg:px-14"
        >
          <div className="hold-content mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-8 will-change-transform lg:grid-cols-12">
            <div className="parallax-card order-2 will-change-transform lg:order-1 lg:col-span-5">
              <div className="max-w-sm space-y-3 rounded-2xl bg-[rgba(251,250,248,0.96)] p-5 text-[#14161D] shadow-[0_20px_50px_rgba(0,0,0,0.30)]">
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
                  <p className="mt-1 text-base leading-relaxed text-[#3A3F4B]">
                    Acknowledged by maintenance and routed automatically with a shared status timeline.
                  </p>
                </div>
                <div className="flex items-center justify-between border-t border-black/10 pt-3 text-sm">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#116A41]">
                    <CheckCircle2 className="h-4 w-4" /> Status: Ongoing
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#14161D] px-2.5 py-1 text-sm font-semibold text-white">
                    <ThumbsUp className="h-3.5 w-3.5" /> Upvote
                  </span>
                </div>
              </div>
            </div>

            <div className="order-1 max-w-lg space-y-5 lg:order-2 lg:col-span-6 lg:col-start-7 lg:ml-auto lg:text-right">
              <h2
                className="text-[2rem] font-bold leading-[1.0] tracking-[-0.03em] text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.75)] sm:text-[3.85rem] lg:text-[4.4rem]"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                Report the broken fan once.
              </h2>
              <p className="max-w-md text-base leading-relaxed text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.8)] lg:ml-auto">
                If someone already has, add your vote anonymously. Unanswered complaints escalate to the warden after 24 hours.
              </p>
              <div className="pt-2 sm:pt-4">
                <div className="h-px w-full max-w-sm bg-white/40 lg:ml-auto" />
                <p className="mt-2.5 text-sm font-medium text-white">10:00 am · Complaints</p>
              </div>
            </div>
          </div>
        </section>

        {/* Camera-travel leg: complaints -> mess */}
        <div className="tour-leg h-[38svh]" aria-hidden="true" />

        {/* Scene 3: Mess Dining Hall — Text LEFT, Light Card RIGHT */}
        <section
          id="scene-mess"
          className="flex min-h-[100svh] flex-col justify-end px-5 pb-28 pt-24 sm:justify-center sm:px-10 sm:py-24 lg:px-14"
        >
          <div className="hold-content mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-8 will-change-transform lg:grid-cols-12">
            <div className="max-w-lg space-y-5 lg:col-span-6">
              <h2
                className="text-[2rem] font-bold leading-[1.0] tracking-[-0.03em] text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.75)] sm:text-[3.85rem] lg:text-[4.4rem]"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                Meals planned without the guesswork.
              </h2>
              <p className="max-w-md text-base leading-relaxed text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.8)]">
                Pick a time slot, skip a meal before 9:00 PM IST the previous day, or pause your meals while away. Staff see live expected headcounts.
              </p>
              <div className="pt-2 sm:pt-4">
                <div className="h-px w-full max-w-sm bg-white/40" />
                <p className="mt-2.5 text-sm font-medium text-white">12:30 pm · Mess</p>
              </div>
            </div>

            <div className="parallax-card will-change-transform lg:col-span-5 lg:col-start-8 lg:ml-auto lg:w-full lg:max-w-sm">
              <div className="space-y-3.5 rounded-2xl bg-[rgba(251,250,248,0.96)] p-5 text-[#14161D] shadow-[0_20px_50px_rgba(0,0,0,0.30)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-lg font-bold text-[#14161D]">
                    <UtensilsCrossed className="h-5 w-5 text-[#a34427]" />
                    Today&apos;s Lunch
                  </span>
                  <span className="rounded-full bg-[#14161D] px-2.5 py-0.5 text-sm font-semibold text-white">
                    Cutoff 9 PM IST
                  </span>
                </div>
                <p className="rounded-lg border border-black/8 bg-white p-3 text-base leading-relaxed text-[#3A3F4B]">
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
                <p className="border-t border-black/10 pt-2.5 text-sm text-[#555B68]">
                  Also includes weekly copy, trip pauses, meal feedback &amp; monthly mess selection.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Camera-travel leg: mess -> outpass */}
        <div className="tour-leg h-[38svh]" aria-hidden="true" />

        {/* Scene 4: Main Gate / Outpass — Light Card LEFT, Text RIGHT */}
        <section
          id="scene-gate"
          className="flex min-h-[100svh] flex-col justify-end px-5 pb-28 pt-24 sm:justify-center sm:px-10 sm:py-24 lg:px-14"
        >
          <div className="hold-content mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-8 will-change-transform lg:grid-cols-12">
            <div className="parallax-card order-2 will-change-transform lg:order-1 lg:col-span-5">
              <div className="max-w-sm space-y-3.5 rounded-2xl bg-[rgba(251,250,248,0.96)] p-5 text-[#14161D] shadow-[0_20px_50px_rgba(0,0,0,0.30)]">
                <div>
                  <span className="rounded-full bg-[#E3F4EA] px-2.5 py-0.5 text-sm font-semibold text-[#116A41]">
                    Approved
                  </span>
                  <p className="mt-2 text-lg font-bold text-[#14161D]">Outpass approved</p>
                  <p className="mt-0.5 text-base text-[#3A3F4B]">Show your QR at the main gate.</p>
                </div>
                <div className="grid grid-cols-3 gap-2 border-t border-black/10 pt-3 text-sm text-[#3A3F4B]">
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

            <div className="order-1 max-w-lg space-y-5 lg:order-2 lg:col-span-6 lg:col-start-7 lg:ml-auto lg:text-right">
              <h2
                className="text-[2rem] font-bold leading-[1.0] tracking-[-0.03em] text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.75)] sm:text-[3.85rem] lg:text-[4.4rem]"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                Going home? The gate already knows.
              </h2>
              <p className="max-w-md text-base leading-relaxed text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.8)] lg:ml-auto">
                Your parent confirms by OTP, your warden approves, and security scans your single-use QR pass at exit and return.
              </p>
              <div className="pt-2 sm:pt-4">
                <div className="h-px w-full max-w-sm bg-white/40 lg:ml-auto" />
                <p className="mt-2.5 text-sm font-medium text-white">1:30 pm · Outpass</p>
              </div>
            </div>
          </div>
        </section>

        {/* Camera-travel leg: outpass -> safety */}
        <div className="tour-leg h-[38svh]" aria-hidden="true" />

        {/* Scene 5: Night Facade — Text LEFT */}
        <section
          id="scene-night"
          className="flex min-h-[100svh] flex-col justify-end px-5 pb-28 pt-24 sm:justify-center sm:px-10 sm:py-24 lg:px-14"
        >
          <div className="hold-content mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-8 will-change-transform lg:grid-cols-12">
            <div className="max-w-lg space-y-5 lg:col-span-6">
              <h2
                className="text-[2rem] font-bold leading-[1.0] tracking-[-0.03em] text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.75)] sm:text-[3.85rem] lg:text-[4.4rem]"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                At night, hold for two seconds.
              </h2>
              <p className="max-w-md text-base leading-relaxed text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.8)]">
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
      </main>

      {/* BRIGHT EDITORIAL OVERVIEW SECTION (Static warm alabaster, no moving background) */}
      <OverviewSection />

      {/* Slim tour progress bar with clickable stop names (fits cleanly at 360px) */}
      {!inOverview && (
        <nav
          aria-label="Campus tour stops"
          className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-3 sm:px-4"
        >
          <div className="relative max-w-full overflow-hidden rounded-full border border-white/10 bg-[#0b0e14]/80 shadow-lg backdrop-blur-md">
            <div
              ref={progressFillRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-white/60 will-change-transform"
            />
            <div className="flex items-center gap-0.5 overflow-x-auto px-1.5 py-1.5 sm:gap-1 sm:px-2">
              {SCENES.map((sc, i) => (
                <button
                  key={sc.key}
                  type="button"
                  onClick={() => scrollToId(sc.id)}
                  className={`relative shrink-0 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-medium transition sm:px-4 sm:text-sm ${
                    activeScene === i ? "bg-white/15 text-white" : "text-white/60 hover:text-white"
                  }`}
                >
                  {STOP_LABELS[i]}
                </button>
              ))}
            </div>
          </div>
        </nav>
      )}
    </div>
  );
}
