import { describe, expect, it } from "vitest";
import { filterLegacyModels, isLegacyModel } from "../lib/model-visibility";

describe("model visibility helpers", () => {
  const models = [
    { model: { id: "current", legacy: false } },
    { model: { id: "legacy", legacy: true } },
    { model: { id: "unspecified" } },
  ];

  it("hides legacy models by default", () => {
    expect(filterLegacyModels(models, false).map((entry) => entry.model.id)).toEqual([
      "current",
      "unspecified",
    ]);
  });

  it("includes legacy models when enabled", () => {
    expect(filterLegacyModels(models, true).map((entry) => entry.model.id)).toEqual([
      "current",
      "legacy",
      "unspecified",
    ]);
  });

  it("detects legacy models", () => {
    expect(isLegacyModel({ legacy: true })).toBe(true);
    expect(isLegacyModel({ legacy: false })).toBe(false);
    expect(isLegacyModel(undefined)).toBe(false);
  });
});
