"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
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

const DepthScene = dynamic(
  () => import("./depth-scene").then((m) => m.DepthScene),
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

const SCENES = [
  {
    id: "scene-hero",
    key: "hero" as const,
    imageSrc: "/landing/hero.webp",
    depthSrc: "/landing/hero-depth.png",
    fallbackSrc: "/landing/hero.avif",
    alt: "Curved hostel buildings on campus at dusk",
    warmGlow: 0.45,
    redPulse: 0,
    textSide: "left" as const,
  },
  {
    id: "scene-complaints",
    key: "complaints" as const,
    imageSrc: "/landing/complaints.webp",
    depthSrc: "/landing/complaints-depth.png",
    fallbackSrc: "/landing/complaints.avif",
    alt: "Sunlit hostel interior corridor with ceiling fans and study bay",
    warmGlow: 0,
    redPulse: 0,
    textSide: "right" as const,
  },
  {
    id: "scene-mess",
    key: "mess" as const,
    imageSrc: "/landing/mess.webp",
    depthSrc: "/landing/mess-depth.png",
    fallbackSrc: "/landing/mess.avif",
    alt: "Bright modern campus dining and mess hall with wooden tables and serving counter",
    warmGlow: 0,
    redPulse: 0,
    textSide: "left" as const,
  },
  {
    id: "scene-gate",
    key: "gate" as const,
    imageSrc: "/landing/gate.webp",
    depthSrc: "/landing/gate-depth.png",
    fallbackSrc: "/landing/gate.avif",
    alt: "Campus main gate arch with hostel blocks behind",
    warmGlow: 0.12,
    redPulse: 0,
    textSide: "right" as const,
  },
  {
    id: "scene-night",
    key: "night" as const,
    imageSrc: "/landing/night.webp",
    depthSrc: "/landing/night-depth.png",
    fallbackSrc: "/landing/night.avif",
    alt: "Hostel building at night with lit rooms and one glowing red window",
    warmGlow: 0.55,
    redPulse: 1,
    textSide: "left" as const,
  },
];

export function LandingPage() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const bgLayerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const scrollRef = useRef<number[]>([0.5, 0.5, 0.5, 0.5, 0.5]);
  const progressFillRef = useRef<HTMLDivElement | null>(null);

  const [activeScene, setActiveScene] = useState(0);
  const [inOverview, setInOverview] = useState(false);
  const [scrolledHeader, setScrolledHeader] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [hasHeroVideo, setHasHeroVideo] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    fetch("/landing/hero.mp4", { method: "HEAD" })
      .then((res) => {
        if (res.ok && res.headers.get("content-type")?.includes("video")) {
          setHasHeroVideo(true);
        }
      })
      .catch(() => {});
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

  // Real vertical scroll with smooth, consistent zoom-in -> hold -> zoom-out backgrounds
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        start: 40,
        end: "max",
        onToggle: (self) => setScrolledHeader(self.isActive),
      });

      const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
      const smooth = (a: number, b: number, x: number) => {
        const t = clamp01((x - a) / (b - a));
        return t * t * (3 - 2 * t);
      };
      const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

      const mobileQuery = window.matchMedia("(max-width: 767px)");

      // --- Campus tour camera driver ---------------------------------------
      // The track alternates 100svh hold sections with .tour-leg spacers.
      // One scrubbed ScrollTrigger maps scroll position to camera moves, so
      // scrolling back reverses everything. Layers keep scale >= 1 and overlap
      // during travel, so no frame is ever uncovered.
      type Seg = { kind: "hold" | "leg"; idx: number; start: number; end: number };
      let segs: Seg[] = [];
      let contentEls: (HTMLElement | null)[] = [];
      let trackTop = 0;
      let lastActive = -1;

      const measure = () => {
        const main = document.getElementById("story-sections");
        if (!main) return;
        trackTop = main.getBoundingClientRect().top + window.scrollY;
        segs = [];
        contentEls = SCENES.map((sc) =>
          document.getElementById(sc.id)?.querySelector<HTMLElement>(".hold-content") ?? null
        );
        let cursor = trackTop;
        const legs = Array.from(document.querySelectorAll<HTMLElement>(".tour-leg"));
        SCENES.forEach((sc, i) => {
          const hold = document.getElementById(sc.id);
          if (!hold) return;
          const holdH = hold.offsetHeight;
          segs.push({ kind: "hold", idx: i, start: cursor, end: cursor + holdH });
          cursor += holdH;
          const leg = legs[i];
          if (leg && i < SCENES.length - 1) {
            const legH = leg.offsetHeight || window.innerHeight * 0.6;
            segs.push({ kind: "leg", idx: i, start: cursor, end: cursor + legH });
            cursor += legH;
          }
        });
      };

      const setLayer = (
        idx: number,
        x: number,
        scale: number,
        rot: number,
        blur: number,
        opacity: number
      ) => {
        const layer = bgLayerRefs.current[idx];
        if (!layer) return;
        layer.style.opacity = opacity.toFixed(4);
        layer.style.transform = `translate3d(${x.toFixed(3)}%, 0, 0) rotateY(${rot.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
        layer.style.filter = blur > 0.2 ? `blur(${blur.toFixed(2)}px)` : "none";
      };

      const update = () => {
        if (!segs.length) return;
        const pos = window.scrollY - trackTop;
        let seg = segs[segs.length - 1];
        for (const s of segs) {
          if (pos < s.end) {
            seg = s;
            break;
          }
        }

        const simple = reducedMotion;
        const no3d = reducedMotion || mobileQuery.matches;
        scrollRef.current.fill(0.5);

        if (seg.kind === "hold") {
          const p = clamp01((pos - seg.start) / Math.max(1, seg.end - seg.start));
          const idx = seg.idx;
          scrollRef.current[idx] = 0.3 + 0.4 * p;
          if (simple) {
            SCENES.forEach((_, k) => {
              setLayer(k, 0, 1, 0, 0, k === idx ? 1 : 0);
            });
          } else {
            const scale = lerp(1.15, 1.22, p);
            SCENES.forEach((_, k) => {
              if (k === idx) setLayer(k, 0, scale, 0, 0, 1);
              else setLayer(k, k < idx ? -105 : 105, 1, 0, 0, 1);
            });
          }
          if (lastActive !== idx) {
            lastActive = idx;
            setActiveScene(idx);
          }
          const fade =
            idx === 0
              ? 1 - smooth(0.96, 1, p)
              : smooth(0.02, 0.18, p) * (1 - smooth(0.96, 1, p));
          contentEls.forEach((el, k) => {
            if (el) el.style.opacity = k === idx ? fade.toFixed(3) : "0";
          });
        } else {
          const p = clamp01((pos - seg.start) / Math.max(1, seg.end - seg.start));
          const from = seg.idx;
          const to = seg.idx + 1;
          const se = smooth(0.18, 0.82, p);
          const tilt = no3d ? 0 : 5 * Math.sin(Math.PI * se);
          const blur = no3d ? 0 : 6 * Math.sin(Math.PI * p);
          if (simple) {
            const a = smooth(0, 1, p);
            SCENES.forEach((_, k) => {
              if (k === from) setLayer(k, 0, 1, 0, 0, 1 - a);
              else if (k === to) setLayer(k, 0, 1, 0, 0, a);
              else setLayer(k, 0, 1, 0, 0, 0);
            });
          } else {
            const outScale = lerp(1.22, 1.02, smooth(0, 0.55, p));
            const inScale = lerp(1.0, 1.15, smooth(0.45, 1, p));
            SCENES.forEach((_, k) => {
              if (k === from) setLayer(k, -100 * se, outScale, tilt, blur, 1);
              else if (k === to) setLayer(k, 100 * (1 - se), inScale, tilt, blur, 1);
              else setLayer(k, k < from ? -105 : 105, 1, 0, 0, 1);
            });
          }
          const active = p > 0.5 ? to : from;
          if (lastActive !== active) {
            lastActive = active;
            setActiveScene(active);
          }
          contentEls.forEach((el) => {
            if (el) el.style.opacity = "0";
          });
        }

        if (progressFillRef.current) {
          const last = segs[segs.length - 1];
          const total = Math.max(1, last.end - trackTop);
          progressFillRef.current.style.transform = `scaleX(${clamp01(pos / total).toFixed(4)})`;
        }
      };

      measure();
      update();

      ScrollTrigger.create({
        start: 0,
        end: "max",
        onUpdate: update,
        onRefresh: () => {
          measure();
          update();
        },
      });

      if (!reducedMotion) {
        // Hero crisp entrance (starts readable at opacity 1)
        gsap.from("#scene-hero .hero-in", {
          y: 18,
          duration: 0.75,
          ease: "power3.out",
          stagger: 0.06,
          clearProps: "transform",
        });

        // Vertical parallax + smooth text reveal for every subsequent story section
        SCENES.slice(1).forEach((sc) => {
          const el = document.getElementById(sc.id);
          if (!el) return;

          const card = el.querySelector(".parallax-card");
          if (card) {
            gsap.fromTo(
              card,
              { y: 42 },
              {
                y: -22,
                ease: "none",
                scrollTrigger: {
                  trigger: el,
                  start: "top 95%",
                  end: "bottom 10%",
                  scrub: 0.5,
                },
              }
            );
          }

          const copy = el.querySelectorAll(".sec-reveal");
          if (copy.length > 0) {
            gsap.fromTo(
              copy,
              { y: 30, opacity: 0 },
              {
                y: 0,
                opacity: 1,
                duration: 0.72,
                ease: "power3.out",
                stagger: 0.08,
                scrollTrigger: {
                  trigger: el,
                  start: "top 74%",
                  toggleActions: "play none none reverse",
                },
              }
            );
          }
        });
      }

      // Overview section transitions cleanly to crisp static alabaster canvas
      const overviewEl = document.getElementById("overview");
      if (overviewEl) {
        ScrollTrigger.create({
          trigger: overviewEl,
          start: "top 65%",
          end: "bottom bottom",
          onEnter: () => setInOverview(true),
          onLeaveBack: () => setInOverview(false),
        });

        if (!reducedMotion) {
          gsap.fromTo(
            overviewEl.querySelectorAll(".ov-reveal"),
            { y: 26, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.65,
              ease: "power2.out",
              stagger: 0.06,
              scrollTrigger: {
                trigger: overviewEl,
                start: "top 78%",
                toggleActions: "play none none none",
              },
            }
          );
        }
      }
    }, rootRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  const scrollToId = (id: string) => {
    document.getElementById(id)?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
    });
  };

  const activeSide = SCENES[activeScene]?.textSide ?? "left";

  return (
    <div
      ref={rootRef}
      className={`${bricolage.variable} ${instrument.variable} relative min-h-screen w-full overflow-x-clip bg-[#07090e] text-white selection:bg-[#a34427]/30`}
      style={{ fontFamily: "var(--font-instrument), system-ui, sans-serif" }}
    >
      {/* FIXED ARCHITECTURAL BACKDROP (only active during the 5 story scenes; hidden behind Overview) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#07090e] transition-opacity duration-500 ${
          inOverview ? "opacity-0" : "opacity-100"
        }`}
        style={{ perspective: "1200px" }}
      >
        {SCENES.map((sc, idx) => {
          const isNear = Math.abs(activeScene - idx) <= 1;
          return (
            <div
              key={sc.key}
              ref={(el) => {
                bgLayerRefs.current[idx] = el;
              }}
              className="absolute inset-0 overflow-hidden will-change-transform"
              style={{
                opacity: 1,
                transform:
                  idx === 0
                    ? "translate3d(0, 0, 0) scale(1.15)"
                    : "translate3d(105%, 0, 0) scale(1)",
                transformOrigin: "50% 50%",
              }}
            >
              {isNear ? (
                sc.key === "hero" && hasHeroVideo && !reducedMotion ? (
                  <video
                    src="/landing/hero.mp4"
                    poster={sc.fallbackSrc}
                    autoPlay
                    muted
                    loop
                    playsInline
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <DepthScene
                    imageSrc={sc.imageSrc}
                    depthSrc={sc.depthSrc}
                    fallbackSrc={sc.fallbackSrc}
                    alt={sc.alt}
                    pointerRef={pointerRef}
                    scrollRef={scrollRef}
                    sceneIndex={idx}
                    warmGlow={sc.warmGlow}
                    redPulse={sc.redPulse}
                    reducedMotion={reducedMotion}
                    priority={idx === 0}
                  />
                )
              ) : null}
            </div>
          );
        })}

        {/* Directional Gradient Scrim — dark on the text side only, fades by 60% width */}
        <div
          className="absolute inset-0 hidden transition-opacity duration-700 sm:block"
          style={{
            opacity: activeSide === "left" ? 1 : 0,
            background:
              "linear-gradient(90deg, rgba(8,10,18,0.82) 0%, rgba(8,10,18,0.55) 32%, rgba(8,10,18,0.18) 52%, transparent 60%)",
          }}
        />
        <div
          className="absolute inset-0 hidden transition-opacity duration-700 sm:block"
          style={{
            opacity: activeSide === "right" ? 1 : 0,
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
      <NightWindowPulse active={activeScene === 4 && !inOverview} reducedMotion={reducedMotion} />

      {/* Dark top gradient behind the nav so it always reads over photos */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-40 h-28 bg-gradient-to-b from-[rgba(8,10,18,0.85)] to-transparent"
      />

      {/* Minimal Fixed Top Header — adapts cleanly over bright Overview section */}
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
          inOverview
            ? "border-b border-black/10 bg-[#f6f4ef]/90 text-[#14171f] backdrop-blur-md"
            : scrolledHeader
            ? "border-b border-white/10 bg-[#07090e]/70 text-white backdrop-blur-md"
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
          className="flex min-h-[100svh] flex-col justify-end px-5 pb-16 pt-24 sm:justify-center sm:px-10 sm:pb-20 lg:px-14"
        >
          <div className="hold-content mx-auto w-full max-w-[1440px]">
            <div className="max-w-xl space-y-5 sm:pt-8">
              <h1
                className="hero-in text-[2.25rem] font-bold leading-[1.0] tracking-[-0.03em] text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.65)] sm:text-[4.25rem] lg:text-[4.85rem]"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                Hostel life, in one place.
              </h1>
              <p className="hero-in max-w-md text-base leading-relaxed text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.7)]">
                Complaints, mess, outpass, laundry, sports and safety for every hostel on campus.
              </p>
              <div className="hero-in flex flex-wrap items-center gap-3 pt-1">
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
              <div className="hero-in pt-4 sm:pt-8">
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
        <div className="tour-leg h-[60svh]" aria-hidden="true" />

        {/* Scene 2: Corridor / Complaints — Light Card LEFT, Text RIGHT */}
        <section
          id="scene-complaints"
          className="flex min-h-[100svh] flex-col justify-end px-5 py-24 sm:justify-center sm:px-10 lg:px-14"
        >
          <div className="hold-content mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="parallax-card order-2 lg:order-1 lg:col-span-5">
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
                className="sec-reveal text-[2rem] font-bold leading-[1.0] tracking-[-0.03em] text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.75)] sm:text-[3.85rem] lg:text-[4.4rem]"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                Report the broken fan once.
              </h2>
              <p className="sec-reveal max-w-md text-base leading-relaxed text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.8)] lg:ml-auto">
                If someone already has, add your vote anonymously. Unanswered complaints escalate to the warden after 24 hours.
              </p>
              <div className="sec-reveal pt-2 sm:pt-4">
                <div className="h-px w-full max-w-sm bg-white/40 lg:ml-auto" />
                <p className="mt-2.5 text-sm font-medium text-white">10:00 am · Complaints</p>
              </div>
            </div>
          </div>
        </section>

        {/* Camera-travel leg: complaints -> mess */}
        <div className="tour-leg h-[60svh]" aria-hidden="true" />

        {/* Scene 3: Mess Dining Hall — Text LEFT, Light Card RIGHT */}
        <section
          id="scene-mess"
          className="flex min-h-[100svh] flex-col justify-end px-5 py-24 sm:justify-center sm:px-10 lg:px-14"
        >
          <div className="hold-content mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="max-w-lg space-y-5 lg:col-span-6">
              <h2
                className="sec-reveal text-[2rem] font-bold leading-[1.0] tracking-[-0.03em] text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.75)] sm:text-[3.85rem] lg:text-[4.4rem]"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                Meals planned without the guesswork.
              </h2>
              <p className="sec-reveal max-w-md text-base leading-relaxed text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.8)]">
                Pick a time slot, skip a meal before 9:00 PM IST the previous day, or pause your meals while away. Staff see live expected headcounts.
              </p>
              <div className="sec-reveal pt-2 sm:pt-4">
                <div className="h-px w-full max-w-sm bg-white/40" />
                <p className="mt-2.5 text-sm font-medium text-white">12:30 pm · Mess</p>
              </div>
            </div>

            <div className="parallax-card lg:col-span-5 lg:col-start-8 lg:ml-auto lg:w-full lg:max-w-sm">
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
        <div className="tour-leg h-[60svh]" aria-hidden="true" />

        {/* Scene 4: Main Gate / Outpass — Light Card LEFT, Text RIGHT */}
        <section
          id="scene-gate"
          className="flex min-h-[100svh] flex-col justify-end px-5 py-24 sm:justify-center sm:px-10 lg:px-14"
        >
          <div className="hold-content mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="parallax-card order-2 lg:order-1 lg:col-span-5">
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
                className="sec-reveal text-[2rem] font-bold leading-[1.0] tracking-[-0.03em] text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.75)] sm:text-[3.85rem] lg:text-[4.4rem]"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                Going home? The gate already knows.
              </h2>
              <p className="sec-reveal max-w-md text-base leading-relaxed text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.8)] lg:ml-auto">
                Your parent confirms by OTP, your warden approves, and security scans your single-use QR pass at exit and return.
              </p>
              <div className="sec-reveal pt-2 sm:pt-4">
                <div className="h-px w-full max-w-sm bg-white/40 lg:ml-auto" />
                <p className="mt-2.5 text-sm font-medium text-white">1:30 pm · Outpass</p>
              </div>
            </div>
          </div>
        </section>

        {/* Camera-travel leg: outpass -> safety */}
        <div className="tour-leg h-[60svh]" aria-hidden="true" />

        {/* Scene 5: Night Facade — Text LEFT */}
        <section
          id="scene-night"
          className="flex min-h-[100svh] flex-col justify-end px-5 py-24 sm:justify-center sm:px-10 lg:px-14"
        >
          <div className="hold-content mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="max-w-lg space-y-5 lg:col-span-6">
              <h2
                className="sec-reveal text-[2rem] font-bold leading-[1.0] tracking-[-0.03em] text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.75)] sm:text-[3.85rem] lg:text-[4.4rem]"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                At night, hold for two seconds.
              </h2>
              <p className="sec-reveal max-w-md text-base leading-relaxed text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.8)]">
                Your warden and security are alerted immediately. In danger, also call 112.
              </p>
              <div className="sec-reveal pt-1">
                <SosDemoButton />
              </div>
              <div className="sec-reveal pt-2 sm:pt-4">
                <div className="h-px w-full max-w-sm bg-white/40" />
                <p className="mt-2.5 text-sm font-medium text-white">11:45 pm · Safety</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* BRIGHT EDITORIAL OVERVIEW SECTION (Static warm alabaster, no moving background) */}
      <OverviewSection />

      {/* Slim tour progress bar with clickable stop names */}
      {!inOverview && (
        <nav
          aria-label="Campus tour stops"
          className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4"
        >
          <div className="relative flex items-center gap-1 overflow-hidden rounded-full border border-white/10 bg-[#0b0e14]/75 px-2 py-1.5 shadow-lg backdrop-blur-md">
            <div
              ref={progressFillRef}
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-white/60"
              style={{ transform: "scaleX(0)" }}
            />
            {SCENES.map((sc, i) => (
              <button
                key={sc.key}
                type="button"
                onClick={() => scrollToId(sc.id)}
                className={`relative whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition sm:px-4 ${
                  activeScene === i ? "bg-white/15 text-white" : "text-white/60 hover:text-white"
                }`}
              >
                {STOP_LABELS[i]}
              </button>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
