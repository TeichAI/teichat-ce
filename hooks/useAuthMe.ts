"use client";

import { useCallback, useEffect, useState } from "react";

interface AuthMeUsage {
  remaining?: number;
  resetDate?: string | null;
}

interface AuthMeResponse {
  usage?: AuthMeUsage;
}

export function useAuthMe(enabled = true) {
  const [limitError, setLimitError] = useState(false);
  const [resetDate, setResetDate] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setLimitError(false);
      setResetDate(null);
      return;
    }

    try {
      const response = await fetch("/api/auth/me", {
        cache: "no-store",
      });
      if (!response.ok) {
        return;
      }

      const data = (await response.json()) as AuthMeResponse;
      setResetDate(data.usage?.resetDate ?? null);
      setLimitError((data.usage?.remaining ?? 1) <= 0);
    } catch (error) {
      console.error("Failed to load auth state:", error);
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return {
    limitError,
    resetDate,
    setLimitError,
    refresh,
  };
}
