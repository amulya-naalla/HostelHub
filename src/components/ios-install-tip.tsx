"use client";

import { useEffect, useState } from "react";
import { Share, X } from "lucide-react";

const DISMISS_KEY = "hh_ios_install_dismissed";

export function IosInstallTip() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      const isIos =
        /iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as { standalone?: boolean }).standalone === true;
      if (isIos && !standalone && !localStorage.getItem(DISMISS_KEY)) {
        setShow(true);
      }
    } catch {
      // ignore
    }
  }, []);

  if (!show) return null;

  return (
    <div className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-md rounded-xl border border-border bg-panel p-3 shadow-lg">
      <div className="flex items-start gap-3">
        <Share className="mt-0.5 h-5 w-5 shrink-0 text-amber-text" aria-hidden="true" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold text-foreground">Install HostelHub</p>
          <p className="mt-0.5 text-muted-foreground">
            Tap the <span className="font-semibold text-foreground">Share</span> button in Safari, then{" "}
            <span className="font-semibold text-foreground">Add to Home Screen</span>.
          </p>
        </div>
        <button
          onClick={() => {
            try {
              localStorage.setItem(DISMISS_KEY, "1");
            } catch {
              // ignore
            }
            setShow(false);
          }}
          className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
          aria-label="Dismiss install tip"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
