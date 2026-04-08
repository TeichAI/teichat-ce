import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { badRequest, requireApiUser, toApiErrorResponse, unauthorized } from "@/lib/api";
import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const currentUser = await requireApiUser();
    const body = await req.json();
    const currentPassword =
      typeof body.currentPassword === "string" ? body.currentPassword.trim() : "";
    const newPassword =
      typeof body.newPassword === "string" ? body.newPassword.trim() : "";

    if (newPassword.length < 8) {
      throw badRequest("Password must be at least 8 characters");
    }

    const user = await prisma.user.findUnique({
      where: { id: currentUser.id },
      select: {
        passwordHash: true,
      },
    });

    if (!user) {
      throw unauthorized();
    }

    if (user.passwordHash) {
      if (!currentPassword) {
        throw badRequest("Current password is required");
      }

      const matches = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!matches) {
        throw badRequest("Current password is incorrect");
      }
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await prisma.user.update({
      where: { id: currentUser.id },
      data: { passwordHash },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to update password", "Password update error:");
  }
}
