import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  asTrimmedString,
  assertAdminRuntimeConfigMutable,
  resetAdminConfigCaches,
} from "@/lib/admin-config";
import { badRequest, conflict, requireApiSuperUser, toApiErrorResponse } from "@/lib/api";

function isUniqueConstraintError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export async function POST(req: Request) {
  try {
    await requireApiSuperUser();
    assertAdminRuntimeConfigMutable();

    const body = await req.json();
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

    const endpoint = await prisma.appEndpoint.create({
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
    }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return toApiErrorResponse(conflict("An endpoint with that name already exists"), "Failed to create endpoint", "Admin endpoint POST conflict:");
    }

    return toApiErrorResponse(error, "Failed to create endpoint", "Admin endpoint POST error:");
  }
}
