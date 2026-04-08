import { NextResponse } from "next/server";
import { getCurrentDbUser } from "@/lib/user/auth";
import { prisma } from "@/lib/db";
import { deleteUserAndRelatedData } from "@/lib/user/deletion";

export async function DELETE() {
  try {
    const currentUser = await getCurrentDbUser();

    if (!currentUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await deleteUserAndRelatedData(prisma, currentUser.id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete account error:", error);
    return NextResponse.json(
      { error: "Failed to delete account" },
      { status: 500 }
    );
  }
}
