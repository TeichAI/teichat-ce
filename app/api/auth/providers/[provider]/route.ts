import { NextResponse } from "next/server";
import { badRequest, requireApiUser, toApiErrorResponse } from "@/lib/api";
import { prisma } from "@/lib/db";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  try {
    const currentUser = await requireApiUser();
    const { provider } = await params;

    if (provider !== "huggingface") {
      throw badRequest("Unsupported provider");
    }

    const [user, accountCount, linkedAccount] = await Promise.all([
      prisma.user.findUnique({
        where: { id: currentUser.id },
        select: {
          passwordHash: true,
        },
      }),
      prisma.account.count({
        where: {
          userId: currentUser.id,
        },
      }),
      prisma.account.findFirst({
        where: {
          userId: currentUser.id,
          provider,
        },
        select: {
          provider: true,
        },
      }),
    ]);

    if (!linkedAccount) {
      throw badRequest("That provider is not linked to your account");
    }

    if (!user?.passwordHash && accountCount <= 1) {
      throw badRequest("Add a password before unlinking your only sign-in method");
    }

    await prisma.account.deleteMany({
      where: {
        userId: currentUser.id,
        provider,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to unlink provider", "Provider unlink error:");
  }
}
