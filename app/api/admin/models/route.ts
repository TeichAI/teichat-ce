import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  asBoolean,
  asOptionalTrimmedString,
  asTrimmedString,
  assertAdminRuntimeConfigMutable,
  resetAdminConfigCaches,
  serializeModel,
} from "@/lib/admin-config";
import { getCompanyLogo } from "@/lib/company-catalog";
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
    const endpointId = asTrimmedString(body?.endpointId);
    const modelId = asTrimmedString(body?.modelId);
    const displayName = asOptionalTrimmedString(body?.displayName);
    const company = asOptionalTrimmedString(body?.company);
    const description = asOptionalTrimmedString(body?.description);

    if (!endpointId) {
      throw badRequest("Model endpoint is required");
    }

    if (!modelId) {
      throw badRequest("Model ID is required");
    }

    const endpoint = await prisma.appEndpoint.findUnique({
      where: { id: endpointId },
      select: { id: true },
    });

    if (!endpoint) {
      throw badRequest("Selected endpoint was not found");
    }

    const lastModel = await prisma.appModel.findFirst({
      where: { endpointId },
      orderBy: [
        { sortOrder: "desc" },
        { createdAt: "desc" },
      ],
      select: {
        sortOrder: true,
      },
    });

    const model = await prisma.appModel.create({
      data: {
        endpointId,
        modelId,
        displayName,
        thinking: asBoolean(body?.thinking),
        vision: asBoolean(body?.vision),
        stealth: asBoolean(body?.stealth),
        privacyWarning: asBoolean(body?.privacyWarning),
        noAuth: asBoolean(body?.noAuth),
        legacy: asBoolean(body?.legacy),
        isNew: asBoolean(body?.isNew),
        company,
        companyLogo: getCompanyLogo(company) || null,
        description,
        sortOrder: (lastModel?.sortOrder ?? -1) + 1,
      },
      include: {
        endpoint: true,
      },
    });

    resetAdminConfigCaches();

    return NextResponse.json({
      model: serializeModel(model),
    }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return toApiErrorResponse(conflict("That model already exists for the selected endpoint"), "Failed to create model", "Admin model POST conflict:");
    }

    return toApiErrorResponse(error, "Failed to create model", "Admin model POST error:");
  }
}
