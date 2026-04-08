export interface LegacyModelLike {
  model: {
    legacy?: boolean;
  };
}

export function filterLegacyModels<T extends LegacyModelLike>(
  models: T[],
  showLegacyModels: boolean
) {
  if (showLegacyModels) {
    return models;
  }

  return models.filter((entry) => entry.model.legacy !== true);
}

export function isLegacyModel(model: { legacy?: boolean } | null | undefined) {
  return model?.legacy === true;
}
