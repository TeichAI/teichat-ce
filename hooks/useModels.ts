import { useState, useEffect } from "react";

export interface ModelInfo {
  endpoint: string;
  model: {
    id: string;
    display_name: string;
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
  };
}

interface ModelsResponse {
  models?: ModelInfo[];
  companyOrder?: string[];
}

export function getModelPresentation(availableModels: ModelInfo[], selectedModel?: string) {
  if (!selectedModel) {
    return { displayName: undefined, companyLogo: undefined };
  }

  const modelInfo = availableModels.find((model) => model.model.id === selectedModel);
  return {
    displayName: modelInfo?.model.display_name,
    companyLogo: modelInfo?.model.company_logo,
  };
}

export function useModels(selectedModel: string) {
  const [availableModels, setAvailableModels] = useState<ModelInfo[]>([]);
  const [companyOrder, setCompanyOrder] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchModels = async () => {
      try {
        setIsLoading(true);
        const response = await fetch("/api/models", {
          cache: "no-store",
        });
        if (response.ok) {
          const data: ModelsResponse = await response.json();
          setAvailableModels(Array.isArray(data.models) ? data.models : []);
          setCompanyOrder(Array.isArray(data.companyOrder) ? data.companyOrder : []);
        }
      } catch (error) {
        console.error("Failed to fetch models:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchModels();
  }, []);

  const supportsVision =
    availableModels.find((m) => m.model.id === selectedModel)?.model.vision === true;

  return { availableModels, companyOrder, isLoading, supportsVision };
}
