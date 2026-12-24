import fs from "fs/promises";
import path from "path";
import { randomToken } from "./crypto";
import { AppError } from "./errors";

const ALLOWED_MIME = new Map<string, string>([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

const UPLOAD_DIR = path.join(process.cwd(), "uploads");

export interface StoredFile {
  storageKey: string;
  url: string;
}

export async function saveUploadedImage(file: File): Promise<StoredFile> {
  if (!file || file.size === 0) {
    throw new AppError(400, "Empty file upload");
  }
  if (file.size > MAX_BYTES) {
    throw new AppError(400, "Image must be 5 MB or smaller");
  }
  const ext = ALLOWED_MIME.get(file.type);
  if (!ext) {
    throw new AppError(400, "Only JPG, PNG, and WebP images are allowed");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const storageKey = `${Date.now()}-${randomToken(12)}${ext}`;

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || "hostelhub-uploads";

  if (supabaseUrl && supabaseKey) {
    const res = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${storageKey}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${supabaseKey}`,
        apikey: supabaseKey,
        "Content-Type": file.type,
        "x-upsert": "false",
      },
      body: buffer,
    });
    if (!res.ok) {
      throw new AppError(500, "Failed to upload image to storage");
    }
    return {
      storageKey,
      url: `/api/uploads/${encodeURIComponent(storageKey)}`,
    };
  }

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  await fs.writeFile(path.join(UPLOAD_DIR, storageKey), buffer);
  return {
    storageKey,
    url: `/api/uploads/${encodeURIComponent(storageKey)}`,
  };
}

export async function readStoredImage(
  storageKey: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  // Prevent path traversal strictly
  if (!/^[a-zA-Z0-9._-]+\.(jpg|png|webp)$/.test(storageKey)) {
    return null;
  }
  const ext = path.extname(storageKey).toLowerCase();
  const contentType =
    ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || "hostelhub-uploads";

  if (supabaseUrl && supabaseKey) {
    const res = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${storageKey}`, {
      headers: {
        Authorization: `Bearer ${supabaseKey}`,
        apikey: supabaseKey,
      },
    });
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return { buffer: Buffer.from(arr), contentType };
  }

  try {
    const buffer = await fs.readFile(path.join(UPLOAD_DIR, storageKey));
    return { buffer, contentType };
  } catch {
    return null;
  }
}
