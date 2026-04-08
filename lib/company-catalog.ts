export interface CompanyCatalogEntry {
  id: string;
  name: string;
  iconPath: string;
  aliases?: string[];
}

export const COMPANY_CATALOG: CompanyCatalogEntry[] = [
  { id: "google", name: "Google", iconPath: "/icons/google.png" },
  { id: "hugging-face", name: "Hugging Face", iconPath: "/icons/huggingface-color.png", aliases: ["HuggingFace"] },
  { id: "meta", name: "Meta", iconPath: "/icons/meta-color.png" },
  { id: "minimax", name: "MiniMax", iconPath: "/icons/minimax-color.png" },
  { id: "moonshot", name: "Moonshot", iconPath: "/icons/moonshot.png" },
  { id: "nous-research", name: "Nous Research", iconPath: "/icons/nousresearch.png", aliases: ["NousResearch"] },
  { id: "nvidia", name: "Nvidia", iconPath: "/icons/nvidia.png" },
  { id: "openai", name: "OpenAI", iconPath: "/icons/openai.png" },
  { id: "open-router", name: "Open Router", iconPath: "/icons/openrouter.png", aliases: ["OpenRouter"] },
  { id: "qwen", name: "Qwen", iconPath: "/icons/qwen-color.png" },
  { id: "xai", name: "xAI", iconPath: "/icons/xai.png" },
  { id: "xiaomi-mimo", name: "Xiaomi MiMo", iconPath: "/icons/xiaomimimo.png", aliases: ["XiaomiMimo"] },
  { id: "z-ai", name: "Z.ai", iconPath: "/icons/zai.png", aliases: ["ZAI", "zai"] },
];

function normalizeCompanyName(value: string) {
  return value.trim().toLowerCase().replace(/[\s._-]+/g, "");
}

export function getAvailableCompanies() {
  return COMPANY_CATALOG.map((entry) => ({
    id: entry.id,
    name: entry.name,
    iconPath: entry.iconPath,
  }));
}

export function getCompanyLogo(company: string | null | undefined) {
  if (!company) {
    return undefined;
  }

  const normalized = normalizeCompanyName(company);
  const match = COMPANY_CATALOG.find((entry) => {
    if (normalizeCompanyName(entry.name) === normalized) {
      return true;
    }

    return entry.aliases?.some((alias) => normalizeCompanyName(alias) === normalized);
  });

  return match?.iconPath;
}

export function getEffectiveCompanyOrder(order: string[] | null | undefined) {
  const seen = new Set<string>();
  const normalizedOrder: string[] = [];

  for (const entry of order || []) {
    const company = typeof entry === "string" ? entry.trim() : "";
    if (!company) {
      continue;
    }

    const normalized = normalizeCompanyName(company);
    if (seen.has(normalized)) {
      continue;
    }

    seen.add(normalized);
    normalizedOrder.push(company);
  }

  for (const company of COMPANY_CATALOG) {
    const normalized = normalizeCompanyName(company.name);
    if (seen.has(normalized)) {
      continue;
    }

    seen.add(normalized);
    normalizedOrder.push(company.name);
  }

  return normalizedOrder;
}
