"use client";

/**
 * Re-encodes an image file via HTML canvas to strip EXIF/GPS metadata
 * and ensure JPG/PNG/WebP output under 5 MB.
 */
export async function stripImageMetadata(file: File): Promise<File> {
  const allowed = ["image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(file.type)) {
    throw new Error("Only JPG, PNG, and WebP images are allowed");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Image must be 5 MB or smaller");
  }

  const bitmap = await createImageBitmap(file);
  const maxDim = 1600;
  let width = bitmap.width;
  let height = bitmap.height;
  if (width > maxDim || height > maxDim) {
    const scale = maxDim / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process image");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const outType = file.type === "image/png" ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Image encoding failed"))),
      outType,
      0.85
    );
  });

  if (blob.size > 5 * 1024 * 1024) {
    throw new Error("Processed image still exceeds 5 MB");
  }

  const ext = outType === "image/png" ? ".png" : ".jpg";
  return new File([blob], `upload${ext}`, { type: outType });
}
