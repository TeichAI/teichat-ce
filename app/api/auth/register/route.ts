import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { conflict, toApiErrorResponse, badRequest } from "@/lib/api";
import { isOnboardingRequired } from "@/lib/user/auth";
import { getConfig } from "@/lib/config";
import { prisma } from "@/lib/db";

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export async function POST(req: Request) {
  try {
    const config = await getConfig();
    const onboardingRequired = await isOnboardingRequired();

    if (onboardingRequired) {
      return NextResponse.json(
        { error: "Initial setup must be completed at /setup/onboarding" },
        { status: 403 }
      );
    }

    if (!config.auth.registration) {
      return NextResponse.json(
        { error: "Registration is disabled" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const password = typeof body.password === "string" ? body.password.trim() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";

    if (!email) {
      throw badRequest("Email is required");
    }

    if (password.length < 8) {
      throw badRequest("Password must be at least 8 characters");
    }

    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw conflict("An account with that email already exists");
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await prisma.user.create({
      data: {
        email,
        name: name || null,
        passwordHash,
        role: "USER",
      },
      select: {
        id: true,
      },
    });

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to create account", "Registration error:");
  }
}
