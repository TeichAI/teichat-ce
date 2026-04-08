import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import type { UserRole } from "@prisma/client";

const DEFAULT_APP_URL = "http://localhost:3000";
export const SUPER_USER_ROLE: UserRole = "SUPER_USER";
export const DEFAULT_USER_ROLE: UserRole = "USER";

export type AppUser = {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
  createdAt: Date | null;
  updatedAt: Date | null;
};

export function getAppBaseUrl() {
  return process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || DEFAULT_APP_URL;
}

function normalizeOrigin(url: string) {
  return url.replace(/\/+$/, "");
}

export function getRequestBaseUrl(request: Request) {
  const forwardedHost = request.headers.get("x-forwarded-host");

  if (forwardedHost) {
    const forwardedProto =
      request.headers.get("x-forwarded-proto") ||
      (forwardedHost.includes("localhost") ? "http" : "https");

    return normalizeOrigin(`${forwardedProto}://${forwardedHost}`);
  }

  return normalizeOrigin(new URL(request.url).origin);
}

export function getResolvedAppBaseUrl(request?: Request) {
  if (request) {
    return getRequestBaseUrl(request);
  }

  return normalizeOrigin(getAppBaseUrl());
}

function toAppUser(user: {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}): AppUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function hasAnySuperUsers() {
  const superUserCount = await prisma.user.count({
    where: {
      role: SUPER_USER_ROLE,
    },
  });

  return superUserCount > 0;
}

export async function isOnboardingRequired() {
  return !(await hasAnySuperUsers());
}

export async function getCurrentUserId() {
  const session = await auth();
  return session?.user?.id ?? null;
}

export async function getCurrentDbUser() {
  const userId = await getCurrentUserId();
  if (!userId) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return user ? toAppUser(user) : null;
}
