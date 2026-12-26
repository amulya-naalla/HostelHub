"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import {
  Shirt,
  CalendarCheck2,
  Megaphone,
  MessageSquare,
  ArrowRight,
  Pin,
  Clock,
} from "lucide-react";
import { SEED_HOSTELS, ROLE_LABELS, type Role } from "@/lib/constants";

const STAFF_ROLE_LIST: { num: string; role: Role; desc: string }[] = [
  {
    num: "01",
    role: "WARDEN",
    desc: "Own hostel outpasses, visitors, complaints, announcements, and SOS alerts.",
  },
  {
    num: "02",
    role: "SECURITY",
    desc: "Gate QR scan, SOS response, night requests, incidents, and unannounced visitors.",
  },
  {
    num: "03",
    role: "MESS_STAFF",
    desc: "Daily menus, meal slots, expected headcounts, and post-meal feedback.",
  },
  {
    num: "04",
    role: "LAUNDRY_STAFF",
    desc: "Order queue, pickup item counts, stage updates, and delay flags.",
  },
  {
    num: "05",
    role: "MAINTENANCE",
    desc: "Category-routed civil, electrical, room, and internet tickets.",
  },
  {
    num: "06",
    role: "ADMIN",
    desc: "Roster import, capacities, settings, slot blocks, and audited overrides.",
  },
];

const LAUNDRY_STAGES = [
  "Placed",
  "Confirmed",
  "Picked up",
  "Washing",
  "Drying",
  "Delivered",
];

const SPORTS_CHIPS = [
  "Squash",
  "Table tennis",
  "Cricket",
  "Football",
  "Volleyball",
  "Swimming pool",
  "Gym",
];

export function OverviewSection() {
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const root = sectionRef.current;
    if (!root) return;
    const els = Array.from(root.querySelectorAll<HTMLElement>(".ov-reveal"));
    if (!els.length) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches || typeof IntersectionObserver === "undefined") {
      els.forEach((el) => {
        el.style.opacity = "1";
        el.style.transform = "none";
      });
      return;
    }

    const reveal = (el: HTMLElement) => {
      el.style.opacity = "1";
      el.style.transform = "translate3d(0, 0, 0)";
    };

    const vh = window.innerHeight;
    els.forEach((el) => {
      // Never hide items already at or above the viewport (e.g. clicking "For staff")
      if (el.getBoundingClientRect().top <= vh * 0.95) {
        reveal(el);
      } else {
        el.style.opacity = "0";
        el.style.transform = "translate3d(0, 18px, 0)";
        el.style.transition = "opacity 0.5s ease-out, transform 0.5s ease-out";
      }
    });

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            reveal(entry.target as HTMLElement);
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.05, rootMargin: "0px 0px -40px 0px" }
    );

    els.forEach((el) => {
      if (el.style.opacity !== "1") io.observe(el);
    });

    return () => io.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      id="overview"
      className="relative z-20 border-t border-black/10 bg-[#f6f4ef] px-5 py-20 text-[#14161D] sm:px-10 sm:py-28 lg:px-14"
    >
      <div className="mx-auto max-w-[1440px] space-y-24">
        {/* === BENTO MODULES === */}
        <div className="space-y-10">
          <div className="ov-reveal flex flex-col justify-between gap-4 border-b border-black/10 pb-8 sm:flex-row sm:items-end">
            <div className="max-w-2xl space-y-2">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#a34427]">
                Around the hostel
              </p>
              <h2
                className="text-3xl font-bold leading-[1.04] tracking-[-0.03em] text-[#14161D] sm:text-5xl"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                Everything else that keeps a hostel running.
              </h2>
            </div>
            <p className="max-w-xs text-base leading-relaxed text-[#3A3F4B]">
              Every module shares the same login, status timeline, and instant notifications.
            </p>
          </div>

          {/* Asymmetric Editorial Bento Grid */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Laundry — 7 cols */}
            <div className="ov-reveal flex flex-col justify-between gap-6 rounded-2xl border border-black/8 bg-white p-6 shadow-[0_10px_30px_rgba(20,23,31,0.05)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_40px_rgba(20,23,31,0.09)] sm:p-8 lg:col-span-7">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#f3e7e1] text-[#a34427]">
                    <Shirt className="h-5 w-5" />
                  </div>
                  <h3
                    className="text-2xl font-bold tracking-tight text-[#14161D]"
                    style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
                  >
                    Laundry
                  </h3>
                  <p className="max-w-md text-base leading-relaxed text-[#3A3F4B]">
                    Schedule pickup and delivery slots, pick services and treatments, confirm item counts at pickup, and print receipts.
                  </p>
                </div>
                <span className="hidden rounded-full border border-black/10 bg-[#f6f4ef] px-3 py-1 text-sm font-semibold text-[#3A3F4B] sm:inline-block">
                  No fees
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-black/6 bg-[#faf8f4] p-4">
                {LAUNDRY_STAGES.map((stage, i) => (
                  <div key={stage} className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-sm font-semibold ${
                        i < 3
                          ? "bg-[#14161D] text-white"
                          : i === 3
                          ? "bg-[#a34427] text-white"
                          : "border border-black/12 bg-white text-[#3A3F4B]"
                      }`}
                    >
                      {stage}
                    </span>
                    {i < LAUNDRY_STAGES.length - 1 && (
                      <span className="h-px w-3 bg-black/20" aria-hidden="true" />
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Sports Booking — 5 cols (crisp architectural charcoal contrast card) */}
            <div className="ov-reveal flex flex-col justify-between gap-6 rounded-2xl bg-[#161922] p-6 text-white shadow-[0_14px_34px_rgba(20,23,31,0.16)] transition hover:-translate-y-0.5 sm:p-8 lg:col-span-5">
              <div className="space-y-2">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white">
                  <CalendarCheck2 className="h-5 w-5" />
                </div>
                <h3
                  className="text-2xl font-bold tracking-tight text-white"
                  style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
                >
                  Sports booking
                </h3>
                <p className="text-base leading-relaxed text-white/75">
                  One-hour slots up to 3 days ahead, atomic capacity locks against double-booking, and venue check-in codes.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {SPORTS_CHIPS.map((s) => (
                  <span
                    key={s}
                    className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-sm font-medium text-white/95"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>

            {/* Announcements — 5 cols */}
            <div className="ov-reveal flex flex-col justify-between gap-6 rounded-2xl border border-black/8 bg-white p-6 shadow-[0_10px_30px_rgba(20,23,31,0.05)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_40px_rgba(20,23,31,0.09)] sm:p-8 lg:col-span-5">
              <div className="space-y-2">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#f3e7e1] text-[#a34427]">
                  <Megaphone className="h-5 w-5" />
                </div>
                <h3
                  className="text-2xl font-bold tracking-tight text-[#14161D]"
                  style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
                >
                  Announcements
                </h3>
                <p className="text-base leading-relaxed text-[#3A3F4B]">
                  Pinned notices scoped to campus, hostel, or mess, with unread indicators and read tracking for staff.
                </p>
              </div>
              <div className="space-y-2 rounded-xl border border-black/8 bg-[#faf8f4] p-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#14161D]">
                    <Pin className="h-3.5 w-3.5 text-[#a34427]" />
                    Water tank maintenance
                  </span>
                  <span className="rounded bg-[#a34427] px-2 py-0.5 text-sm font-semibold text-white">
                    Pinned
                  </span>
                </div>
                <p className="flex items-center gap-1.5 text-[#555B68]">
                  <Clock className="h-3 w-3" /> Saturday · 10:00 AM – 1:00 PM IST
                </p>
              </div>
            </div>

            {/* Hostel Forum — 7 cols */}
            <div className="ov-reveal flex flex-col justify-between gap-6 rounded-2xl border border-black/8 bg-[#ede9e0] p-6 shadow-[0_10px_30px_rgba(20,23,31,0.04)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_40px_rgba(20,23,31,0.08)] sm:p-8 lg:col-span-7">
              <div className="space-y-2">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#14161D] shadow-sm">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <h3
                  className="text-2xl font-bold tracking-tight text-[#14161D]"
                  style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
                >
                  Hostel forum
                </h3>
                <p className="max-w-md text-base leading-relaxed text-[#3A3F4B]">
                  Dedicated hostel chat organized into General, Help, and Lost &amp; Found, with message reporting and audited warden moderation.
                </p>
              </div>

              <div className="space-y-2.5 rounded-xl border border-black/8 bg-white p-4">
                <div className="flex gap-1.5 text-sm font-semibold">
                  <span className="rounded-full bg-[#14161D] px-3 py-1 text-white">General</span>
                  <span className="rounded-full bg-[#f6f4ef] px-3 py-1 text-[#3A3F4B]">Help</span>
                  <span className="rounded-full bg-[#f6f4ef] px-3 py-1 text-[#3A3F4B]">Lost &amp; Found</span>
                </div>
                <div className="rounded-lg bg-[#faf8f4] px-3 py-2 text-sm text-[#3A3F4B]">
                  <span className="font-semibold">Resident:</span> Found a blue water bottle near the lobby desk — handed it to security.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* === STAFF OPERATIONS === */}
        <div id="staff" className="scroll-mt-24 space-y-8 border-t border-black/10 pt-20">
          <div className="ov-reveal flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div className="max-w-xl space-y-2">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#a34427]">
                For staff
              </p>
              <h2
                className="text-3xl font-bold leading-[1.06] tracking-[-0.03em] text-[#14161D] sm:text-4xl"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                Every role lands on its own queue.
              </h2>
            </div>
            <Link
              href="/login"
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[6px] bg-[#14161D] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#a34427]"
            >
              Open staff portal
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {STAFF_ROLE_LIST.map((item) => (
              <div
                key={item.role}
                className="ov-reveal group rounded-xl border border-black/8 bg-white p-5 shadow-[0_6px_20px_rgba(20,23,31,0.04)] transition hover:-translate-y-0.5 hover:border-[#a34427]/40 hover:shadow-[0_14px_30px_rgba(20,23,31,0.08)]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-[#a34427]">
                    {item.num}
                  </span>
                  <span className="h-1.5 w-1.5 rounded-full bg-black/15 transition group-hover:bg-[#a34427]" />
                </div>
                <p className="mt-3 text-base font-bold text-[#14161D]">
                  {ROLE_LABELS[item.role]}
                </p>
                <p className="mt-1.5 text-base leading-relaxed text-[#3A3F4B]">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* === AT A GLANCE === */}
        <div className="space-y-8 border-t border-black/10 pt-20">
          <div className="ov-reveal max-w-xl space-y-2">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#a34427]">
              At a glance
            </p>
            <h2
              className="text-3xl font-bold leading-[1.06] tracking-[-0.03em] text-[#14161D] sm:text-4xl"
              style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
            >
              One login runs the whole campus.
            </h2>
          </div>

          <div className="ov-reveal grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-2xl bg-[#161922] p-6 text-white sm:p-8">
              <p
                className="text-4xl font-bold tracking-tight sm:text-5xl"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                {SEED_HOSTELS.length}
              </p>
              <p className="mt-2 text-sm font-medium text-white/70">Campus residences</p>
            </div>
            <div className="rounded-2xl bg-[#161922] p-6 text-white sm:p-8">
              <p
                className="text-4xl font-bold tracking-tight sm:text-5xl"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                {STAFF_ROLE_LIST.length}
              </p>
              <p className="mt-2 text-sm font-medium text-white/70">Staff workspaces</p>
            </div>
            <div className="rounded-2xl bg-[#161922] p-6 text-white sm:p-8">
              <p
                className="text-4xl font-bold tracking-tight sm:text-5xl"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                {SPORTS_CHIPS.length}
              </p>
              <p className="mt-2 text-sm font-medium text-white/70">Bookable sports venues</p>
            </div>
            <div className="rounded-2xl bg-[#a34427] p-6 text-white sm:p-8">
              <p
                className="text-4xl font-bold tracking-tight sm:text-5xl"
                style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
              >
                2s
              </p>
              <p className="mt-2 text-sm font-medium text-white/85">
                Hold-to-alert SOS, with 112 always one tap away
              </p>
            </div>
          </div>
        </div>

        {/* === FOOTER === */}
        <footer className="flex flex-col justify-between gap-4 border-t border-black/10 pt-10 text-sm text-[#555B68] sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <span
              className="text-base font-bold text-[#14161D]"
              style={{ fontFamily: "var(--font-bricolage), system-ui, sans-serif" }}
            >
              HostelHub
            </span>
            <span>Times shown in IST</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/demo/sms" className="transition hover:text-[#14161D]">
              Parent SMS simulator
            </Link>
            <Link
              href="/login"
              className="font-semibold text-[#14161D] transition hover:text-[#a34427]"
            >
              Sign in →
            </Link>
          </div>
        </footer>
      </div>
    </section>
  );
}
