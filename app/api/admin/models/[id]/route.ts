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

    const existing = await prisma.appModel.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw notFound("Model not found");
    }

    const endpoint = await prisma.appEndpoint.findUnique({
      where: { id: endpointId },
      select: { id: true },
    });

    if (!endpoint) {
      throw badRequest("Selected endpoint was not found");
    }

    const model = await prisma.appModel.update({
      where: { id },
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
      },
      include: {
        endpoint: true,
      },
    });

    resetAdminConfigCaches();

    return NextResponse.json({
      model: serializeModel(model),
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return toApiErrorResponse(conflict("That model already exists for the selected endpoint"), "Failed to update model", "Admin model PATCH conflict:");
    }

    return toApiErrorResponse(error, "Failed to update model", "Admin model PATCH error:");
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

    const existing = await prisma.appModel.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw notFound("Model not found");
    }

    await prisma.appModel.delete({
      where: { id },
    });

    resetAdminConfigCaches();

    return NextResponse.json({ success: true });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to delete model", "Admin model DELETE error:");
  }
}
