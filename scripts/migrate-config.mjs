import fs from "fs";
import path from "path";
import process from "process";
import yaml from "js-yaml";
import { PrismaClient } from "@prisma/client";

const APP_CONFIG_ID = "singleton";
const force = process.argv.includes("--force");
const prisma = new PrismaClient();

const COMPANY_ICON_BY_NAME = new Map([
  ["Google", "/icons/google.png"],
  ["Hugging Face", "/icons/huggingface-color.png"],
  ["HuggingFace", "/icons/huggingface-color.png"],
  ["Meta", "/icons/meta-color.png"],
  ["MiniMax", "/icons/minimax-color.png"],
  ["Moonshot", "/icons/moonshot.png"],
  ["Nous Research", "/icons/nousresearch.png"],
  ["NousResearch", "/icons/nousresearch.png"],
  ["Nvidia", "/icons/nvidia.png"],
  ["OpenAI", "/icons/openai.png"],
  ["Open Router", "/icons/openrouter.png"],
  ["OpenRouter", "/icons/openrouter.png"],
  ["Qwen", "/icons/qwen-color.png"],
  ["xAI", "/icons/xai.png"],
  ["Xiaomi MiMo", "/icons/xiaomimimo.png"],
  ["XiaomiMimo", "/icons/xiaomimimo.png"],
  ["Z.ai", "/icons/zai.png"],
  ["ZAI", "/icons/zai.png"],
  ["zai", "/icons/zai.png"],
]);

function normalizeString(value) {
  return typeof value === "string" ? value.trim() : "";
}

function getCompanyLogo(company) {
  if (!company) {
    return null;
  }

  return COMPANY_ICON_BY_NAME.get(company) || null;
}

function readLegacyConfig() {
  const configPath = path.join(process.cwd(), "teichat.yml");
  if (!fs.existsSync(configPath)) {
    throw new Error("Could not find teichat.yml in the current working directory.");
  }

  const parsed = yaml.load(fs.readFileSync(configPath, "utf8"));
  if (!parsed || typeof parsed !== "object") {
    throw new Error("teichat.yml is empty or invalid.");
  }

  const auth = parsed.auth && typeof parsed.auth === "object" ? parsed.auth : {};
  const features = parsed.features && typeof parsed.features === "object" ? parsed.features : {};
  const title = parsed.title && typeof parsed.title === "object" ? parsed.title : {};
  const endpointsInput = Array.isArray(parsed.endpoints) ? parsed.endpoints : [];

  const endpoints = endpointsInput.flatMap((endpoint) => {
    const name = normalizeString(endpoint?.name);
    const url = normalizeString(endpoint?.url);
    const keyEnv = normalizeString(endpoint?.key_env);

    if (!name || !url || !keyEnv) {
      return [];
    }

    const modelsInput = Array.isArray(endpoint?.models) ? endpoint.models : [];
    const models = modelsInput.flatMap((model) => {
      const modelId = normalizeString(model?.id);
      if (!modelId) {
        return [];
      }

      const company = normalizeString(model?.company) || null;

      return [{
        modelId,
        displayName: normalizeString(model?.display_name) || null,
        thinking: model?.thinking === true,
        vision: model?.vision === true,
        stealth: model?.stealth === true,
        privacyWarning: model?.privacyWarning === true,
        noAuth: model?.noAuth === true,
        legacy: model?.legacy === true,
        isNew: model?.new === true,
        company,
        companyLogo: normalizeString(model?.company_logo) || getCompanyLogo(company),
        description: normalizeString(model?.description) || null,
      }];
    });

    return [{
      name,
      url,
      keyEnv,
      models,
    }];
  });

  return {
    authRegistrationEnabled: auth.registration === true,
    authGuestModeEnabled: auth.guestMode !== false && auth.guest_mode !== false,
    featureSearchEnabled: features.search !== false,
    featureCodeExecutionEnabled: features.code_execution !== false,
    featureUploadsEnabled: features.uploads !== false,
    companyOrder: Array.isArray(parsed.company_order)
      ? parsed.company_order.filter((entry) => typeof entry === "string" && entry.trim().length > 0)
      : [],
    endpoints,
    titleEndpoint: normalizeString(title.endpoint) || null,
    titleModel: normalizeString(title.model) || null,
  };
}

async function main() {
  const existingConfig = await prisma.appConfig.findUnique({
    where: { id: APP_CONFIG_ID },
    select: { id: true },
  });

  if (existingConfig && !force) {
    throw new Error(
      "Database config already exists. Re-run with `npm run migrateConfig -- --force` if you want to replace it from teichat.yml."
    );
  }

  const legacyConfig = readLegacyConfig();

  await prisma.$transaction(async (tx) => {
    if (existingConfig) {
      await tx.appConfig.update({
        where: { id: APP_CONFIG_ID },
        data: {
          titleModelRefId: null,
        },
      });

      await tx.appEndpoint.deleteMany({});
    } else {
      await tx.appConfig.create({
        data: {
          id: APP_CONFIG_ID,
          authRegistrationEnabled: false,
          authGuestModeEnabled: true,
          featureSearchEnabled: true,
          featureCodeExecutionEnabled: true,
          featureUploadsEnabled: true,
          companyOrder: [],
        },
      });
    }

    await tx.appConfig.update({
      where: { id: APP_CONFIG_ID },
      data: {
        authRegistrationEnabled: legacyConfig.authRegistrationEnabled,
        authGuestModeEnabled: legacyConfig.authGuestModeEnabled,
        featureSearchEnabled: legacyConfig.featureSearchEnabled,
        featureCodeExecutionEnabled: legacyConfig.featureCodeExecutionEnabled,
        featureUploadsEnabled: legacyConfig.featureUploadsEnabled,
        companyOrder: legacyConfig.companyOrder,
      },
    });

    const createdModelIds = new Map();

    for (const endpoint of legacyConfig.endpoints) {
      const createdEndpoint = await tx.appEndpoint.create({
        data: {
          name: endpoint.name,
          url: endpoint.url,
          keyEnv: endpoint.keyEnv,
        },
      });

      for (const [index, model] of endpoint.models.entries()) {
        const createdModel = await tx.appModel.create({
          data: {
            endpointId: createdEndpoint.id,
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
            companyLogo: model.companyLogo,
            description: model.description,
            sortOrder: index,
          },
        });

        createdModelIds.set(`${endpoint.name}::${model.modelId}`, createdModel.id);
      }
    }

    const titleModelRefId =
      legacyConfig.titleEndpoint && legacyConfig.titleModel
        ? createdModelIds.get(`${legacyConfig.titleEndpoint}::${legacyConfig.titleModel}`) || null
        : null;

    await tx.appConfig.update({
      where: { id: APP_CONFIG_ID },
      data: {
        titleModelRefId,
      },
    });
  });

  const endpointCount = await prisma.appEndpoint.count();
  const modelCount = await prisma.appModel.count();

  console.log(
    `Migrated teichat.yml into the database with ${endpointCount} endpoint${endpointCount === 1 ? "" : "s"} and ${modelCount} model${modelCount === 1 ? "" : "s"}.`
  );
  if (force) {
    console.log("Existing database-backed config was replaced because --force was provided.");
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
