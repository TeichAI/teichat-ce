import fs from "fs";
import path from "path";
import yaml from "js-yaml";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCompanyLogo } from "@/lib/company-catalog";

export interface Model {
  id: string;
  display_name?: string;
  thinking?: boolean;
  vision?: boolean;
  stealth?: boolean;
  privacyWarning?: boolean;
  noAuth?: boolean;
  legacy?: boolean;
  new?: boolean;
  company?: string;
  company_logo?: string;
  description?: string;
}

export interface Endpoint {
  name: string;
  url: string;
  key_env: string;
  models: Model[];
}

export interface AuthConfig {
  registration: boolean;
  guestMode?: boolean;
}

export interface FeatureConfig {
  search?: boolean;
  code_execution?: boolean;
  uploads?: boolean;
}

export interface TitleConfig {
  model: string;
  endpoint: string;
}

export interface Config {
  auth: AuthConfig;
  features?: FeatureConfig;
  endpoints: Endpoint[];
  company_order?: string[];
  title?: TitleConfig;
}

export interface ResolvedFeatureFlags {
  search: boolean;
  codeExecution: boolean;
  uploads: boolean;
}

export const APP_CONFIG_ID = "singleton";

type LegacyConfig = Config & {
  endpoints?: Array<
    Endpoint & {
      pull_models?: boolean;
    }
  >;
};

let cachedConfigPromise: Promise<Config> | null = null;

export function isUseLegacyConfig(): boolean {
  const raw = process.env.USE_LEGACY_CONFIG;
  if (raw === undefined || raw === "") {
    return false;
  }

  const normalized = raw.trim().toLowerCase();
  return (
    normalized === "1" ||
    normalized === "true" ||
    normalized === "yes" ||
    normalized === "on"
  );
}

function loadLegacyConfigResolved(): Promise<Config> {
  return Promise.resolve(readLegacyConfigFile() ?? getDefaultConfig());
}

function getDefaultConfig(): Config {
  return {
    auth: {
      registration: false,
      guestMode: true,
    },
    features: {
      search: true,
      code_execution: true,
      uploads: true,
    },
    company_order: [],
    endpoints: [],
  };
}

function normalizeString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function readLegacyConfigFile(): Config | null {
  const configPath = path.join(process.cwd(), "teichat.yml");
  if (!fs.existsSync(configPath)) {
    return null;
  }

  const parsed = yaml.load(fs.readFileSync(configPath, "utf8")) as LegacyConfig | null;
  if (!parsed || typeof parsed !== "object") {
    return null;
  }

  const authRegistrationEnabled =
    typeof parsed.auth?.registration === "boolean" ? parsed.auth.registration : false;
  const guestMode =
    parsed.auth?.guestMode ??
    ((parsed.auth as { guest_mode?: boolean } | undefined)?.guest_mode ?? true);
  const companyOrder = Array.isArray(parsed.company_order)
    ? parsed.company_order.filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0)
    : [];
  const endpoints = Array.isArray(parsed.endpoints)
    ? parsed.endpoints.flatMap((endpoint) => {
        const name = normalizeString(endpoint.name);
        const url = normalizeString(endpoint.url);
        const keyEnv = normalizeString(endpoint.key_env);

        if (!name || !url || !keyEnv) {
          return [];
        }

        return [{
          name,
          url,
          key_env: keyEnv,
          models: Array.isArray(endpoint.models)
            ? endpoint.models.flatMap((model) => {
                const id = normalizeString(model.id);
                if (!id) {
                  return [];
                }

                return [{
                  id,
                  display_name: normalizeString(model.display_name) || undefined,
                  thinking: model.thinking === true,
                  vision: model.vision === true,
                  stealth: model.stealth === true,
                  privacyWarning: model.privacyWarning === true,
                  noAuth: model.noAuth === true,
                  legacy: model.legacy === true,
                  new: model.new === true,
                  company: normalizeString(model.company) || undefined,
                  company_logo: normalizeString(model.company_logo) || undefined,
                  description: normalizeString(model.description) || undefined,
                }];
              })
            : [],
        }];
      })
    : [];

  const titleEndpoint = normalizeString(parsed.title?.endpoint);
  const titleModel = normalizeString(parsed.title?.model);

  return {
    auth: {
      registration: authRegistrationEnabled,
      guestMode,
    },
    features: {
      search: parsed.features?.search !== false,
      code_execution: parsed.features?.code_execution !== false,
      uploads: parsed.features?.uploads !== false,
    },
    company_order: companyOrder,
    endpoints,
    title: titleEndpoint && titleModel
      ? {
          endpoint: titleEndpoint,
          model: titleModel,
        }
      : undefined,
  };
}

function isUniqueConstraintError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

async function ensureDatabaseConfigSeeded() {
  const existing = await prisma.appConfig.findUnique({
    where: { id: APP_CONFIG_ID },
    select: { id: true },
  });

  if (existing) {
    return;
  }

  const sourceConfig = readLegacyConfigFile() || getDefaultConfig();

  try {
    await prisma.$transaction(async (tx) => {
      const config = await tx.appConfig.findUnique({
        where: { id: APP_CONFIG_ID },
        select: { id: true },
      });

      if (config) {
        return;
      }

      await tx.appConfig.create({
        data: {
          id: APP_CONFIG_ID,
          authRegistrationEnabled: sourceConfig.auth.registration,
          authGuestModeEnabled: sourceConfig.auth.guestMode !== false,
          featureSearchEnabled: sourceConfig.features?.search !== false,
          featureCodeExecutionEnabled: sourceConfig.features?.code_execution !== false,
          featureUploadsEnabled: sourceConfig.features?.uploads !== false,
          companyOrder: sourceConfig.company_order || [],
        },
      });

      const createdModelIdsByEndpointAndModel = new Map<string, string>();

      for (const endpoint of sourceConfig.endpoints) {
        const createdEndpoint = await tx.appEndpoint.create({
          data: {
            name: endpoint.name,
            url: endpoint.url,
            keyEnv: endpoint.key_env,
          },
        });

        for (const [index, model] of endpoint.models.entries()) {
          const companyLogo = model.company_logo || getCompanyLogo(model.company) || null;

          const createdModel = await tx.appModel.create({
            data: {
              endpointId: createdEndpoint.id,
              modelId: model.id,
              displayName: model.display_name || null,
              thinking: model.thinking === true,
              vision: model.vision === true,
              stealth: model.stealth === true,
              privacyWarning: model.privacyWarning === true,
              noAuth: model.noAuth === true,
              legacy: model.legacy === true,
              isNew: model.new === true,
              company: model.company || null,
              companyLogo,
              description: model.description || null,
              sortOrder: index,
            },
          });

          createdModelIdsByEndpointAndModel.set(
            `${endpoint.name}::${model.id}`,
            createdModel.id
          );
        }
      }

      if (sourceConfig.title) {
        const titleModelRefId =
          createdModelIdsByEndpointAndModel.get(
            `${sourceConfig.title.endpoint}::${sourceConfig.title.model}`
          ) || null;

        if (titleModelRefId) {
          await tx.appConfig.update({
            where: { id: APP_CONFIG_ID },
            data: {
              titleModelRefId,
            },
          });
        }
      }
    });
  } catch (error) {
    if (!isUniqueConstraintError(error)) {
      throw error;
    }
  }
}

async function loadConfigFromDatabase(): Promise<Config> {
  await ensureDatabaseConfigSeeded();

  const [configRecord, endpointRecords] = await Promise.all([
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
        models: {
          orderBy: [
            { sortOrder: "asc" },
            { createdAt: "asc" },
          ],
        },
      },
    }),
  ]);

  if (!configRecord) {
    return getDefaultConfig();
  }

  return {
    auth: {
      registration: configRecord.authRegistrationEnabled,
      guestMode: configRecord.authGuestModeEnabled,
    },
    features: {
      search: configRecord.featureSearchEnabled,
      code_execution: configRecord.featureCodeExecutionEnabled,
      uploads: configRecord.featureUploadsEnabled,
    },
    company_order: configRecord.companyOrder,
    endpoints: endpointRecords.map((endpoint) => ({
      name: endpoint.name,
      url: endpoint.url,
      key_env: endpoint.keyEnv,
      models: endpoint.models.map((model) => ({
        id: model.modelId,
        display_name: model.displayName || model.modelId,
        thinking: model.thinking,
        vision: model.vision,
        stealth: model.stealth,
        privacyWarning: model.privacyWarning,
        noAuth: model.noAuth,
        legacy: model.legacy,
        new: model.isNew,
        company: model.company || undefined,
        company_logo: model.companyLogo || getCompanyLogo(model.company) || undefined,
        description: model.description || undefined,
      })),
    })),
    title:
      configRecord.titleModel &&
      configRecord.titleModel.endpoint &&
      configRecord.titleModel.modelId
        ? {
            endpoint: configRecord.titleModel.endpoint.name,
            model: configRecord.titleModel.modelId,
          }
        : undefined,
  };
}

export function resetConfigCache() {
  cachedConfigPromise = null;
}

export async function getConfig(): Promise<Config> {
  if (isUseLegacyConfig()) {
    if (!cachedConfigPromise) {
      cachedConfigPromise = loadLegacyConfigResolved().catch((error) => {
        cachedConfigPromise = null;
        throw error;
      });
    }

    return cachedConfigPromise;
  }

  if (!cachedConfigPromise) {
    cachedConfigPromise = loadConfigFromDatabase().catch((error) => {
      cachedConfigPromise = null;
      throw error;
    });
  }

  return cachedConfigPromise;
}

export function getApiKey(keyEnvName: string): string | undefined {
  return process.env[keyEnvName];
}

export function getCompanyOrder(config: Config): string[] {
  if (!Array.isArray(config.company_order)) {
    return [];
  }

  return config.company_order.filter(
    (company): company is string => typeof company === "string" && company.trim().length > 0
  );
}

export function getFeatureFlags(config: Config): ResolvedFeatureFlags {
  return {
    search: config.features?.search !== false,
    codeExecution: config.features?.code_execution !== false,
    uploads: config.features?.uploads !== false,
  };
}

export function isGuestModeEnabled(config: Config): boolean {
  const auth = config.auth as (AuthConfig & { guest_mode?: boolean }) | undefined;
  if (!auth) {
    return true;
  }

  const mode = auth.guestMode ?? auth.guest_mode;
  return mode !== false;
}
