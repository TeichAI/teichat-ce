"use client";

import { useCallback, useEffect, useState } from "react";
import type { ThinkingEffort } from "@/components/chat/ModelSelector";
import {
  CHAT_PREFERENCES_SYNC_EVENT,
  persistCodeExecutionEnabled,
  persistNerdStatsEnabled,
  persistPreferredModel,
  persistSearchEnabled,
  persistShowLegacyModels,
  persistThinkingEffort,
  readStoredChatPreferences,
} from "@/lib/chat-client";

export function useChatPreferences() {
  const [selectedModel, setSelectedModelState] = useState("");
  const [thinkingEffort, setThinkingEffortState] = useState<ThinkingEffort>("medium");
  const [searchEnabled, setSearchEnabledState] = useState(false);
  const [codeExecutionEnabled, setCodeExecutionEnabledState] = useState(false);
  const [nerdStatsEnabled, setNerdStatsEnabledState] = useState(false);
  const [showLegacyModels, setShowLegacyModelsState] = useState(false);

  useEffect(() => {
    const syncFromStorage = () => {
      const stored = readStoredChatPreferences();
      if (stored.selectedModel !== undefined) {
        setSelectedModelState(stored.selectedModel);
      }
      if (stored.thinkingEffort) {
        setThinkingEffortState(stored.thinkingEffort);
      }
      if (typeof stored.searchEnabled === "boolean") {
        setSearchEnabledState(stored.searchEnabled);
      }
      if (typeof stored.codeExecutionEnabled === "boolean") {
        setCodeExecutionEnabledState(stored.codeExecutionEnabled);
      }
      if (typeof stored.nerdStatsEnabled === "boolean") {
        setNerdStatsEnabledState(stored.nerdStatsEnabled);
      }
      if (typeof stored.showLegacyModels === "boolean") {
        setShowLegacyModelsState(stored.showLegacyModels);
      }
    };

    syncFromStorage();
    window.addEventListener("storage", syncFromStorage);
    window.addEventListener(CHAT_PREFERENCES_SYNC_EVENT, syncFromStorage);

    return () => {
      window.removeEventListener("storage", syncFromStorage);
      window.removeEventListener(CHAT_PREFERENCES_SYNC_EVENT, syncFromStorage);
    };
  }, []);

  const setSelectedModel = useCallback(
    (model: string, options?: { persist?: boolean }) => {
      setSelectedModelState(model);
      if (options?.persist) {
        persistPreferredModel(model);
      }
    },
    []
  );

  const setThinkingEffort = useCallback((effort: ThinkingEffort) => {
    setThinkingEffortState(effort);
    persistThinkingEffort(effort);
  }, []);

  const setSearchEnabled = useCallback((enabled: boolean) => {
    setSearchEnabledState(enabled);
    persistSearchEnabled(enabled);
  }, []);

  const setCodeExecutionEnabled = useCallback((enabled: boolean) => {
    setCodeExecutionEnabledState(enabled);
    persistCodeExecutionEnabled(enabled);
  }, []);

  const setNerdStatsEnabled = useCallback((enabled: boolean) => {
    setNerdStatsEnabledState(enabled);
    persistNerdStatsEnabled(enabled);
  }, []);

  const setShowLegacyModels = useCallback((enabled: boolean) => {
    setShowLegacyModelsState(enabled);
    persistShowLegacyModels(enabled);
  }, []);

  return {
    selectedModel,
    thinkingEffort,
    searchEnabled,
    codeExecutionEnabled,
    nerdStatsEnabled,
    showLegacyModels,
    setSelectedModel,
    setThinkingEffort,
    setSearchEnabled,
    setCodeExecutionEnabled,
    setNerdStatsEnabled,
    setShowLegacyModels,
  };
}
