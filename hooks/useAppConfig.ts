import { useState, useEffect } from "react";

interface AppConfig {
  auth?: { registration: boolean; guestMode?: boolean };
  features?: {
    search: boolean;
    codeExecution: boolean;
    uploads: boolean;
  };
  huggingfaceAuth: boolean;
  turnstile?: {
    enabled: boolean;
    siteKey: string | null;
  };
}

export function useAppConfig() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/config")
      .then((res) => res.json())
      .then((data: AppConfig) => setConfig(data))
      .catch(() => setError("Failed to load configuration"));
  }, []);

  return { config, error };
}
