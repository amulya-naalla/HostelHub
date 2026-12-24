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
    return NextResponse.json(
      {
        error: first ? `${first.path.join(".") || "input"}: ${first.message}` : "Invalid input",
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
