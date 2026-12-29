"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, CameraOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function QrScanner({
  onScan,
  placeholder = "Or paste / type pass code manually",
}: {
  onScan: (value: string) => void;
  placeholder?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);
  const lastCodeRef = useRef<string>("");

  useEffect(() => {
    if (!cameraActive) return;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let cancelled = false;

    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const tick = () => {
          if (cancelled) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext("2d");
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height);
              if (code?.data && code.data !== lastCodeRef.current) {
                lastCodeRef.current = code.data;
                setCameraActive(false);
                onScan(code.data.trim());
                return;
              }
            }
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        setCameraError("Camera unavailable. Use manual code entry below.");
        setCameraActive(false);
      }
    };

    start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraActive, onScan]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant={cameraActive ? "secondary" : "default"}
          onClick={() => {
            lastCodeRef.current = "";
            setCameraError(null);
            setCameraActive((v) => !v);
          }}
        >
          {cameraActive ? (
            <>
              <CameraOff className="h-4 w-4" /> Stop Camera
            </>
          ) : (
            <>
              <Camera className="h-4 w-4" /> Start QR Camera
            </>
          )}
        </Button>
      </div>

      {cameraError && (
        <p className="text-xs text-amber-600 dark:text-amber-400">{cameraError}</p>
      )}

      {cameraActive && (
        <div className="relative overflow-hidden rounded-xl border bg-black">
          <video ref={videoRef} className="w-full max-h-72 object-cover" playsInline muted />
          <canvas ref={canvasRef} className="hidden" />
          <div className="pointer-events-none absolute inset-0 border-2 border-primary/60" />
        </div>
      )}

      <form
        noValidate
        className="space-y-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = manual.trim();
          if (!trimmed) {
            setManualError("Enter or paste a pass token before verifying.");
            return;
          }
          setManualError(null);
          onScan(trimmed);
        }}
      >
        <div className="flex gap-2">
          <Input
            value={manual}
            onChange={(e) => {
              setManual(e.target.value);
              if (manualError) setManualError(null);
            }}
            placeholder={placeholder}
          />
          <Button type="submit" variant="outline">
            Verify
          </Button>
        </div>
        {manualError && (
          <p role="alert" className="text-xs text-sos">
            {manualError}
          </p>
        )}
      </form>
    </div>
  );
}
