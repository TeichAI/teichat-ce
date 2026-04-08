import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getUsage } from "@/lib/user/usage";
import { requireApiUser, toApiErrorResponse } from "@/lib/api";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
};

export async function GET() {
  try {
    const currentUser = await requireApiUser();
    const [usage, authState] = await Promise.all([
      getUsage(currentUser.id),
      requireAuthState(currentUser.id),
    ]);

    return NextResponse.json(
      {
        user: {
          id: currentUser.id,
          email: currentUser.email,
          name: currentUser.name,
          role: currentUser.role,
          createdAt: currentUser.createdAt,
          updatedAt: currentUser.updatedAt,
          hasPassword: authState.hasPassword,
          linkedAccounts: authState.linkedAccounts,
        },
        usage,
      },
      {
        headers: NO_STORE_HEADERS,
      }
    );
  } catch (error) {
    return toApiErrorResponse(error, "Failed to fetch user information", "Get user error:");
  }
}

async function requireAuthState(userId: string) {
  const [user, accounts] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        passwordHash: true,
      },
    }),
    prisma.account.findMany({
      where: { userId },
      select: {
        provider: true,
      },
    }),
  ]);

  return {
    hasPassword: Boolean(user?.passwordHash),
    linkedAccounts: accounts.map((account) => account.provider),
  };
}
