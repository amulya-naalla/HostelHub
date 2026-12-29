"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrCodeDisplay({
  value,
  size = 240,
  label,
}: {
  value: string;
  size?: number;
  label?: string;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, { width: size, margin: 2 })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value, size]);

  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-border-strong bg-white p-5 text-neutral-900">
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={label || "Pass QR code"}
          width={size}
          height={size}
          className="rounded-md"
        />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="flex items-center justify-center rounded-md bg-neutral-100 text-sm text-neutral-600"
        >
          Generating QR…
        </div>
      )}
      {label && <p className="text-sm font-semibold text-neutral-800">{label}</p>}
      <p className="select-all break-all rounded-md border border-neutral-200 bg-neutral-100 px-3 py-1.5 font-mono text-sm text-neutral-900">
        {value}
      </p>
    </div>
  );
}
