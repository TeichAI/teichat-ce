import { NextResponse } from "next/server";
import {
  SUPER_USER_ROLE,
  getCurrentDbUser,
  type AppUser,
} from "@/lib/user/auth";

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function badRequest(message: string) {
  return new ApiError(message, 400);
}

export function unauthorized(message = "Unauthorized") {
  return new ApiError(message, 401);
}

export function forbidden(message = "Forbidden") {
  return new ApiError(message, 403);
}

export function notFound(message: string) {
  return new ApiError(message, 404);
}

export function conflict(message: string) {
  return new ApiError(message, 409);
}

export async function requireApiUser(): Promise<AppUser> {
  const user = await getCurrentDbUser();
  if (!user) {
    throw unauthorized();
  }

  return user;
}

export async function requireApiSuperUser(): Promise<AppUser> {
  const user = await requireApiUser();
  if (user.role !== SUPER_USER_ROLE) {
    throw forbidden();
  }

  return user;
}

export function toApiErrorResponse(
  error: unknown,
  fallbackMessage: string,
  logLabel: string
) {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error(logLabel, error);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
