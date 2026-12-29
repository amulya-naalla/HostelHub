import { NextRequest, NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { readStoredImage } from "@/lib/storage";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ key: string }> }
) {
  try {
    await requireApiUser();
    const { key } = await params;
    const decoded = decodeURIComponent(key);
    const file = await readStoredImage(decoded);
    if (!file) {
      throw new AppError(404, "Image not found");
    }
    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": file.contentType,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
