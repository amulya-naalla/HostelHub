import { NextRequest, NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { saveUploadedImage } from "@/lib/storage";

export async function POST(req: NextRequest) {
  try {
    await requireApiUser();
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new AppError(400, "No image file provided");
    }
    const stored = await saveUploadedImage(file);
    return NextResponse.json(stored);
  } catch (err) {
    return handleApiError(err);
  }
}
