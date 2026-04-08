import {
  type Config,
  type Endpoint,
  type Model,
  getCompanyOrder,
  getConfig,
} from "@/lib/config";

export interface ModelCatalogEntry {
  endpointName: string;
  endpoint: Endpoint;
  model: Model;
}

interface ModelCatalogSnapshot {
  companyOrder: string[];
  entries: ModelCatalogEntry[];
  firstEntryByModelId: Map<string, ModelCatalogEntry>;
}

let cachedCatalog: ModelCatalogSnapshot | null = null;
let inFlightCatalogRequest: Promise<ModelCatalogSnapshot> | null = null;

function normalizeConfiguredModel(model: Model): Model {
  return {
    id: model.id,
    display_name: model.display_name || model.id,
    thinking: model.thinking,
    vision: model.vision,
    stealth: model.stealth,
    privacyWarning: model.privacyWarning,
    noAuth: model.noAuth,
    legacy: model.legacy,
    new: model.new,
    company: model.company,
    company_logo: model.company_logo,
    description: model.description,
  };
}

async function buildModelCatalog(config: Config): Promise<ModelCatalogSnapshot> {
  const entries: ModelCatalogEntry[] = [];
  const firstEntryByModelId = new Map<string, ModelCatalogEntry>();

  for (const endpoint of config.endpoints) {
    for (const model of endpoint.models.map(normalizeConfiguredModel)) {
      const entry: ModelCatalogEntry = {
        endpointName: endpoint.name,
        endpoint,
        model,
      };

      entries.push(entry);
      if (!firstEntryByModelId.has(model.id)) {
        firstEntryByModelId.set(model.id, entry);
      }
    }
  }

  return {
    companyOrder: getCompanyOrder(config),
    entries,
    firstEntryByModelId,
  };
}

async function getModelCatalogSnapshot() {
  if (cachedCatalog) {
    return cachedCatalog;
  }

  if (!inFlightCatalogRequest) {
    inFlightCatalogRequest = getConfig()
      .then((config) => buildModelCatalog(config))
      .then((snapshot) => {
        cachedCatalog = snapshot;
        return snapshot;
      })
      .finally(() => {
        inFlightCatalogRequest = null;
      });
  }

  return inFlightCatalogRequest;
}

export function resetModelCatalogCache() {
  cachedCatalog = null;
  inFlightCatalogRequest = null;
}

export async function getModelCatalog() {
  const snapshot = await getModelCatalogSnapshot();

  return {
    companyOrder: snapshot.companyOrder,
    models: snapshot.entries.map(({ endpointName, model }) => ({
      endpoint: endpointName,
      model,
    })),
  };
}

export async function getModelCatalogEntry(modelId: string) {
  const snapshot = await getModelCatalogSnapshot();
  return snapshot.firstEntryByModelId.get(modelId) || null;
}
