import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { asTrimmedString, assertAdminRuntimeConfigMutable, resetAdminConfigCaches } from "@/lib/admin-config";
import { badRequest, conflict, notFound, requireApiSuperUser, toApiErrorResponse } from "@/lib/api";

function isUniqueConstraintError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiSuperUser();
    assertAdminRuntimeConfigMutable();
    const { id } = await params;
    const body = await req.json();

    const existing = await prisma.appEndpoint.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw notFound("Endpoint not found");
    }

    const name = asTrimmedString(body?.name);
    const url = asTrimmedString(body?.url);
    const keyEnv = asTrimmedString(body?.keyEnv);

    if (!name) {
      throw badRequest("Endpoint name is required");
    }

    if (!url) {
      throw badRequest("Endpoint URL is required");
    }

    if (!keyEnv) {
      throw badRequest("Endpoint API key variable is required");
    }

    const endpoint = await prisma.appEndpoint.update({
      where: { id },
      data: {
        name,
        url,
        keyEnv,
      },
      include: {
        models: true,
      },
    });

    resetAdminConfigCaches();

    return NextResponse.json({
      endpoint: {
        id: endpoint.id,
        name: endpoint.name,
        url: endpoint.url,
        keyEnv: endpoint.keyEnv,
        modelCount: endpoint.models.length,
        createdAt: endpoint.createdAt,
        updatedAt: endpoint.updatedAt,
      },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return toApiErrorResponse(conflict("An endpoint with that name already exists"), "Failed to update endpoint", "Admin endpoint PATCH conflict:");
    }

    return toApiErrorResponse(error, "Failed to update endpoint", "Admin endpoint PATCH error:");
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiSuperUser();
    assertAdminRuntimeConfigMutable();
    const { id } = await params;

    const existing = await prisma.appEndpoint.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw notFound("Endpoint not found");
    }

    await prisma.appEndpoint.delete({
      where: { id },
    });

    resetAdminConfigCaches();

    return NextResponse.json({ success: true });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to delete endpoint", "Admin endpoint DELETE error:");
  }
}
