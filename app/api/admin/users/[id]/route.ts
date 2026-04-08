import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { asTrimmedString, serializeUser } from "@/lib/admin-config";
import { badRequest, notFound, requireApiSuperUser, toApiErrorResponse } from "@/lib/api";
import { SUPER_USER_ROLE } from "@/lib/user/auth";
import { deleteUserAndRelatedData } from "@/lib/user/deletion";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await requireApiSuperUser();
    const { id } = await params;
    const body = await req.json();

    const role = asTrimmedString(body?.role);
    if (role !== "USER" && role !== "SUPER_USER") {
      throw badRequest("Role must be USER or SUPER_USER");
    }

    const existing = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        role: true,
      },
    });

    if (!existing) {
      throw notFound("User not found");
    }

    if (existing.role === SUPER_USER_ROLE && role !== SUPER_USER_ROLE) {
      const superUserCount = await prisma.user.count({
        where: {
          role: SUPER_USER_ROLE,
        },
      });

      if (superUserCount <= 1) {
        throw badRequest("You must keep at least one super user");
      }

      if (currentUser.id === id) {
        throw badRequest("Use another super user account before removing your own access");
      }
    }

    const user = await prisma.user.update({
      where: { id },
      data: {
        role,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({
      user: serializeUser(user),
    });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to update user", "Admin user PATCH error:");
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await requireApiSuperUser();
    const { id } = await params;

    if (currentUser.id === id) {
      throw badRequest("You cannot delete your own account");
    }

    const existing = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        role: true,
      },
    });

    if (!existing) {
      throw notFound("User not found");
    }

    if (existing.role === SUPER_USER_ROLE) {
      const superUserCount = await prisma.user.count({
        where: {
          role: SUPER_USER_ROLE,
        },
      });

      if (superUserCount <= 1) {
        throw badRequest("You must keep at least one super user");
      }
    }

    await deleteUserAndRelatedData(prisma, id);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to delete user", "Admin user DELETE error:");
  }
}
