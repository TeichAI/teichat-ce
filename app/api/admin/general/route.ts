import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  asBoolean,
  asNullableId,
  assertAdminRuntimeConfigMutable,
  ensureAdminConfigReady,
  resetAdminConfigCaches,
} from "@/lib/admin-config";
import { APP_CONFIG_ID } from "@/lib/config";
import { badRequest, requireApiSuperUser, toApiErrorResponse } from "@/lib/api";
import { getEffectiveCompanyOrder } from "@/lib/company-catalog";

export async function PATCH(req: Request) {
  try {
    await requireApiSuperUser();
    assertAdminRuntimeConfigMutable();
    await ensureAdminConfigReady();

    const body = await req.json();
    const auth = body?.auth;
    const features = body?.features;
    const companyOrderInput = Array.isArray(body?.companyOrder) ? body.companyOrder : [];
    const titleModelId = asNullableId(body?.titleModelId);
    const companyOrder = getEffectiveCompanyOrder(
      companyOrderInput.filter((entry: unknown): entry is string => typeof entry === "string")
    );

    if (titleModelId) {
      const titleModel = await prisma.appModel.findUnique({
        where: { id: titleModelId },
        select: { id: true },
      });

      if (!titleModel) {
        throw badRequest("Selected title model was not found");
      }
    }

    const updated = await prisma.appConfig.update({
      where: { id: APP_CONFIG_ID },
      data: {
        authRegistrationEnabled: asBoolean(auth?.registration),
        authGuestModeEnabled: asBoolean(auth?.guestMode),
        featureSearchEnabled: asBoolean(features?.search),
        featureCodeExecutionEnabled: asBoolean(features?.codeExecution),
        featureUploadsEnabled: asBoolean(features?.uploads),
        companyOrder,
        titleModelRefId: titleModelId,
      },
      select: {
        id: true,
      },
    });

    resetAdminConfigCaches();

    return NextResponse.json({
      success: Boolean(updated),
    });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to update general settings", "Admin general PATCH error:");
  }
}
