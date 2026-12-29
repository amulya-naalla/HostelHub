import crypto from "crypto";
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

interface S3Config {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
}

function getS3Config(): S3Config | null {
  const endpoint = process.env.S3_ENDPOINT?.trim();
  const bucket = process.env.S3_BUCKET?.trim();
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }

  return {
    endpoint: endpoint.replace(/\/+$/, ""),
    bucket,
    accessKeyId,
    secretAccessKey,
    region: process.env.S3_REGION?.trim() || "auto",
  };
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmac(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data).digest();
}

export function buildSignedS3Request(params: {
  config: S3Config;
  method: "GET" | "PUT";
  storageKey: string;
  body?: Buffer;
  contentType?: string;
  now?: Date;
}): { url: string; headers: Record<string, string> } {
  const { config, method, storageKey, body, contentType } = params;
  const now = params.now ?? new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);

  const objectUrl = new URL(
    `${config.endpoint}/${encodeURIComponent(config.bucket)}/${encodeURIComponent(storageKey)}`
  );
  const payloadHash = sha256Hex(body ?? "");

  const headersToSign: Record<string, string> = {
    host: objectUrl.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (contentType) {
    headersToSign["content-type"] = contentType;
  }

  const sortedKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headersToSign[k]}\n`).join("");
  const signedHeaders = sortedKeys.join(";");

  const canonicalRequest = [
    method,
    objectUrl.pathname,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmac(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, config.region);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign)
    .digest("hex");

  return {
    url: objectUrl.toString(),
    headers: {
      ...headersToSign,
      Authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  };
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

  const s3 = getS3Config();
  if (s3) {
    const signed = buildSignedS3Request({
      config: s3,
      method: "PUT",
      storageKey,
      body: buffer,
      contentType: file.type,
    });
    const res = await fetch(signed.url, {
      method: "PUT",
      headers: signed.headers,
      body: new Uint8Array(buffer),
    });
    if (!res.ok) {
      throw new AppError(500, "Failed to upload image to object storage");
    }
    return {
      storageKey,
      url: `/api/uploads/${encodeURIComponent(storageKey)}`,
    };
  }

  if (process.env.VERCEL === "1") {
    throw new AppError(
      503,
      "Persistent object storage is not configured. Set S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY."
    );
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

  const s3 = getS3Config();
  if (s3) {
    const signed = buildSignedS3Request({
      config: s3,
      method: "GET",
      storageKey,
    });
    const res = await fetch(signed.url, {
      method: "GET",
      headers: signed.headers,
    });
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return { buffer: Buffer.from(arr), contentType };
  }

  if (process.env.VERCEL === "1") {
    return null;
  }

  try {
    const buffer = await fs.readFile(path.join(UPLOAD_DIR, storageKey));
    return { buffer, contentType };
  } catch {
    return null;
  }
}
