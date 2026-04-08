import type { ThinkingEffort } from "@/components/chat/ModelSelector";

export const CHAT_PREFERENCE_KEYS = {
  preferredModel: "teichat-preferred-model",
  thinkingEffort: "teichat-thinking-effort",
  searchEnabled: "teichat-search-enabled",
  codeExecutionEnabled: "teichat-code-execution-enabled",
  nerdStatsEnabled: "teichat-nerd-stats-enabled",
  showLegacyModels: "teichat-show-legacy-models",
} as const;

export const CHAT_PREFERENCES_SYNC_EVENT = "teichat-chat-preferences-updated";

export interface StoredChatPreferences {
  selectedModel: string;
  thinkingEffort: ThinkingEffort;
  searchEnabled: boolean;
  codeExecutionEnabled: boolean;
  nerdStatsEnabled: boolean;
  showLegacyModels: boolean;
}

function broadcastPreferenceChange() {
  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(new Event(CHAT_PREFERENCES_SYNC_EVENT));
}

export function readStoredChatPreferences(): Partial<StoredChatPreferences> {
  if (typeof window === "undefined") {
    return {};
  }

  const selectedModel = localStorage.getItem(CHAT_PREFERENCE_KEYS.preferredModel) || "";
  const rawThinkingEffort = localStorage.getItem(CHAT_PREFERENCE_KEYS.thinkingEffort);
  const thinkingEffort: ThinkingEffort =
    rawThinkingEffort === "low" || rawThinkingEffort === "medium" || rawThinkingEffort === "high"
      ? rawThinkingEffort
      : "medium";

  return {
    selectedModel,
    thinkingEffort,
    searchEnabled: localStorage.getItem(CHAT_PREFERENCE_KEYS.searchEnabled) === "true",
    codeExecutionEnabled:
      localStorage.getItem(CHAT_PREFERENCE_KEYS.codeExecutionEnabled) === "true",
    nerdStatsEnabled:
      localStorage.getItem(CHAT_PREFERENCE_KEYS.nerdStatsEnabled) === "true",
    showLegacyModels:
      localStorage.getItem(CHAT_PREFERENCE_KEYS.showLegacyModels) === "true",
  };
}

export function persistPreferredModel(model: string | null) {
  if (typeof window === "undefined") {
    return;
  }

  if (model && model.trim()) {
    localStorage.setItem(CHAT_PREFERENCE_KEYS.preferredModel, model);
    broadcastPreferenceChange();
    return;
  }

  localStorage.removeItem(CHAT_PREFERENCE_KEYS.preferredModel);
  broadcastPreferenceChange();
}

export function persistThinkingEffort(effort: ThinkingEffort) {
  if (typeof window === "undefined") {
    return;
  }

  localStorage.setItem(CHAT_PREFERENCE_KEYS.thinkingEffort, effort);
  broadcastPreferenceChange();
}

export function persistSearchEnabled(enabled: boolean) {
  if (typeof window === "undefined") {
    return;
  }

  localStorage.setItem(CHAT_PREFERENCE_KEYS.searchEnabled, String(enabled));
  broadcastPreferenceChange();
}

export function persistCodeExecutionEnabled(enabled: boolean) {
  if (typeof window === "undefined") {
    return;
  }

  localStorage.setItem(CHAT_PREFERENCE_KEYS.codeExecutionEnabled, String(enabled));
  broadcastPreferenceChange();
}

export function persistNerdStatsEnabled(enabled: boolean) {
  if (typeof window === "undefined") {
    return;
  }

  localStorage.setItem(CHAT_PREFERENCE_KEYS.nerdStatsEnabled, String(enabled));
  broadcastPreferenceChange();
}

export function persistShowLegacyModels(enabled: boolean) {
  if (typeof window === "undefined") {
    return;
  }

  localStorage.setItem(CHAT_PREFERENCE_KEYS.showLegacyModels, String(enabled));
  broadcastPreferenceChange();
}
