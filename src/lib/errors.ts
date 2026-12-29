import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class AppError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = "AppError";
  }
}

export function handleApiError(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.status }
    );
  }
  if (err instanceof ZodError) {
    const first = err.errors[0];
    if (!first) {
      return NextResponse.json(
        { error: "Invalid input", issues: err.errors },
        { status: 400 }
      );
    }
    const rawField = first.path.join(".");
    const fieldLabel = rawField
      ? rawField
          .replace(/([a-z])([A-Z])/g, "$1 $2")
          .replace(/^./, (c) => c.toUpperCase())
      : "";
    let msg = first.message;
    if (first.code === "too_small" && first.type === "string" && /^String must contain at least/i.test(msg)) {
      msg = `Must be at least ${first.minimum} character${first.minimum === 1 ? "" : "s"}`;
    } else if (first.code === "too_big" && first.type === "string" && /^String must contain at most/i.test(msg)) {
      msg = `Must be at most ${first.maximum} characters`;
    } else if (msg === "Invalid email") {
      msg = "Please enter a valid email address";
    }
    return NextResponse.json(
      {
        error: fieldLabel ? `${fieldLabel}: ${msg}` : msg,
        issues: err.errors,
      },
      { status: 400 }
    );
  }
  if (err instanceof SyntaxError && err.message.includes("JSON")) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  console.error("[API ERROR]", err);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
