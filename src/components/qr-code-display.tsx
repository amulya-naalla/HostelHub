"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrCodeDisplay({
  value,
  size = 220,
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
    <div className="flex flex-col items-center gap-2 rounded-xl border bg-white p-4 text-slate-900">
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={label || "Pass QR code"}
          width={size}
          height={size}
          className="rounded-lg"
        />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="flex items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-500"
        >
          Generating QR...
        </div>
      )}
      {label && <p className="text-xs font-medium text-slate-600">{label}</p>}
      <p className="select-all break-all rounded bg-slate-100 px-2 py-1 font-mono text-[11px] text-slate-700">
        {value}
      </p>
    </div>
  );
}
