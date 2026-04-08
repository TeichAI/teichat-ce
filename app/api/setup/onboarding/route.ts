import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { badRequest, conflict, toApiErrorResponse } from "@/lib/api";
import { SUPER_USER_ROLE } from "@/lib/user/auth";
import { prisma } from "@/lib/db";

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export async function POST(req: Request) {
  try {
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

    const passwordHash = await bcrypt.hash(password, 12);

    await prisma.$transaction(
      async (tx) => {
        const superUserCount = await tx.user.count({
          where: {
            role: SUPER_USER_ROLE,
          },
        });

        if (superUserCount > 0) {
          throw conflict("Initial setup has already been completed");
        }

        const existingUser = await tx.user.findUnique({
          where: { email },
          select: { id: true },
        });

        if (existingUser) {
          throw conflict("An account with that email already exists");
        }

        await tx.user.create({
          data: {
            email,
            name: name || null,
            passwordHash,
            role: SUPER_USER_ROLE,
          },
          select: {
            id: true,
          },
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      }
    );

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to complete setup", "Onboarding error:");
  }
}
