import type { Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getAvailableCompanies, getCompanyLogo, getEffectiveCompanyOrder } from "@/lib/company-catalog";
import { forbidden } from "@/lib/api";
import { APP_CONFIG_ID, getConfig, isUseLegacyConfig, resetConfigCache, type Config } from "@/lib/config";
import { resetModelCatalogCache } from "@/lib/model-catalog";

type EndpointWithModels = Prisma.AppEndpointGetPayload<{
  include: {
    models: true;
  };
}>;

type ModelWithEndpoint = Prisma.AppModelGetPayload<{
  include: {
    endpoint: true;
  };
}>;

export async function ensureAdminConfigReady() {
  await getConfig();
}

export function assertAdminRuntimeConfigMutable() {
  if (isUseLegacyConfig()) {
    throw forbidden(
      "Runtime configuration is read from teichat.yml while USE_LEGACY_CONFIG is enabled. Unset it to edit settings in the admin panel."
    );
  }
}

function buildLegacyAdminSnapshotFromConfig(config: Config) {
  const legacyEpoch = new Date(0);

  const endpoints = config.endpoints.map((endpoint, epIdx) => ({
    id: `legacy-ep-${epIdx}`,
    name: endpoint.name,
    url: endpoint.url,
    keyEnv: endpoint.key_env,
    modelCount: endpoint.models.length,
    createdAt: legacyEpoch,
    updatedAt: legacyEpoch,
  }));

  const models: Array<ReturnType<typeof serializeModel>> = [];

  for (let epIdx = 0; epIdx < config.endpoints.length; epIdx++) {
    const endpoint = config.endpoints[epIdx];
    const epId = `legacy-ep-${epIdx}`;

    for (let mIdx = 0; mIdx < endpoint.models.length; mIdx++) {
      const model = endpoint.models[mIdx];
      const companyLogo = model.company_logo || getCompanyLogo(model.company) || null;

      models.push({
        id: `legacy-model-${epIdx}-${mIdx}`,
        endpointId: epId,
        endpointName: endpoint.name,
        modelId: model.id,
        displayName: model.display_name ?? null,
        thinking: model.thinking === true,
        vision: model.vision === true,
        stealth: model.stealth === true,
        privacyWarning: model.privacyWarning === true,
        noAuth: model.noAuth === true,
        legacy: model.legacy === true,
        isNew: model.new === true,
        company: model.company || null,
        companyLogo,
        description: model.description ?? null,
        sortOrder: mIdx,
        createdAt: legacyEpoch,
        updatedAt: legacyEpoch,
      });
    }
  }

  let titleModelId: string | null = null;

  if (config.title) {
    const epIdx = config.endpoints.findIndex((e) => e.name === config.title!.endpoint);
    if (epIdx >= 0) {
      const mIdx = config.endpoints[epIdx].models.findIndex((m) => m.id === config.title!.model);
      if (mIdx >= 0) {
        titleModelId = `legacy-model-${epIdx}-${mIdx}`;
      }
    }
  }

  return {
    general: {
      auth: {
        registration: config.auth.registration,
        guestMode: config.auth.guestMode !== false,
      },
      features: {
        search: config.features?.search !== false,
        codeExecution: config.features?.code_execution !== false,
        uploads: config.features?.uploads !== false,
      },
      titleModelId,
      companyOrder: getEffectiveCompanyOrder(config.company_order),
    },
    endpoints,
    models,
  };
}

export function resetAdminConfigCaches() {
  resetConfigCache();
  resetModelCatalogCache();
}

export function serializeEndpoint(endpoint: EndpointWithModels) {
  return {
    id: endpoint.id,
    name: endpoint.name,
    url: endpoint.url,
    keyEnv: endpoint.keyEnv,
    modelCount: endpoint.models.length,
    createdAt: endpoint.createdAt,
    updatedAt: endpoint.updatedAt,
  };
}

export function serializeModel(model: ModelWithEndpoint) {
  return {
    id: model.id,
    endpointId: model.endpointId,
    endpointName: model.endpoint.name,
    modelId: model.modelId,
    displayName: model.displayName,
    thinking: model.thinking,
    vision: model.vision,
    stealth: model.stealth,
    privacyWarning: model.privacyWarning,
    noAuth: model.noAuth,
    legacy: model.legacy,
    isNew: model.isNew,
    company: model.company,
    companyLogo: model.companyLogo || getCompanyLogo(model.company) || null,
    description: model.description,
    sortOrder: model.sortOrder,
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
  };
}

export function serializeUser(user: {
  id: string;
  name: string | null;
  email: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function getAdminSnapshot() {
  await ensureAdminConfigReady();

  if (isUseLegacyConfig()) {
    const config = await getConfig();
    const legacyPartial = buildLegacyAdminSnapshotFromConfig(config);

    const users = await prisma.user.findMany({
      orderBy: [
        { createdAt: "asc" },
        { email: "asc" },
      ],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return {
      useLegacyConfig: true,
      ...legacyPartial,
      users: users.map(serializeUser),
      availableCompanies: getAvailableCompanies(),
    };
  }

  const [configRecord, endpointRecords, modelRecords, users] = await Promise.all([
    prisma.appConfig.findUnique({
      where: { id: APP_CONFIG_ID },
      include: {
        titleModel: {
          include: {
            endpoint: true,
          },
        },
      },
    }),
    prisma.appEndpoint.findMany({
      orderBy: [
        { createdAt: "asc" },
        { name: "asc" },
      ],
      include: {
        models: true,
      },
    }),
    prisma.appModel.findMany({
      orderBy: [
        { sortOrder: "asc" },
        { createdAt: "asc" },
      ],
      include: {
        endpoint: true,
      },
    }),
    prisma.user.findMany({
      orderBy: [
        { createdAt: "asc" },
        { email: "asc" },
      ],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
  ]);

  return {
    useLegacyConfig: false,
    general: {
      auth: {
        registration: configRecord?.authRegistrationEnabled ?? false,
        guestMode: configRecord?.authGuestModeEnabled ?? true,
      },
      features: {
        search: configRecord?.featureSearchEnabled ?? true,
        codeExecution: configRecord?.featureCodeExecutionEnabled ?? true,
        uploads: configRecord?.featureUploadsEnabled ?? true,
      },
      titleModelId: configRecord?.titleModelRefId ?? null,
      titleModel:
        configRecord?.titleModel
          ? {
              id: configRecord.titleModel.id,
              modelId: configRecord.titleModel.modelId,
              endpointId: configRecord.titleModel.endpointId,
              endpointName: configRecord.titleModel.endpoint.name,
              displayName: configRecord.titleModel.displayName || configRecord.titleModel.modelId,
            }
          : null,
      companyOrder: getEffectiveCompanyOrder(configRecord?.companyOrder),
    },
    endpoints: endpointRecords.map(serializeEndpoint),
    models: modelRecords.map(serializeModel),
    users: users.map(serializeUser),
    availableCompanies: getAvailableCompanies(),
  };
}

export function asTrimmedString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function asOptionalTrimmedString(value: unknown) {
  const normalized = asTrimmedString(value);
  return normalized.length > 0 ? normalized : null;
}

export function asBoolean(value: unknown) {
  return value === true;
}

export function asNullableId(value: unknown) {
  const normalized = asOptionalTrimmedString(value);
  return normalized ?? null;
}

export function asNonNegativeInt(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return 0;
  }

  return Math.floor(value);
}
