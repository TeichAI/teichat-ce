import "server-only";

/**
 * Server-side `run_code` tool helpers:
 * - tool schema + Daytona-backed execution
 */

import { formatRunCodeToolSuccess } from "@/lib/code-tool-shared";

type DaytonaSdk = typeof import("@daytonaio/sdk");

type DaytonaCodeRunResponse = {
  result: string;
  artifacts?: { stdout: string; charts?: unknown[] };
};

type DaytonaSandbox = {
  process: {
    codeRun: (
      code: string,
      params: { env: Record<string, string> } | undefined,
      timeoutSec: number
    ) => Promise<DaytonaCodeRunResponse>;
  };
  delete: (timeoutSec: number) => Promise<void>;
};

export const RUN_CODE_TOOL = {
  type: "function",
  function: {
    name: "run_code",
    description:
      "Execute a code snippet in an isolated sandbox (stateless run: each call uses a fresh interpreter). Use for calculations, data processing, or verifying code behavior. The tool result repeats the language and full source you ran, then the program's printed output (stdout), or the text \"No output\" if nothing was printed. Choose language to match the code (python, typescript, or javascript).",
    parameters: {
      type: "object",
      properties: {
        code: {
          type: "string",
          description: "Complete source code to run in the sandbox.",
        },
        language: {
          type: "string",
          enum: ["python", "typescript", "javascript"],
          description: "Sandbox runtime; must match the code you wrote.",
        },
        timeout_ms: {
          type: "number",
          description:
            "Max execution time in milliseconds (default 30000, max 60000).",
        },
        env: {
          type: "object",
          additionalProperties: { type: "string" },
          description: "Optional environment variables for the run.",
        },
      },
      required: ["code", "language"],
    },
  },
} as const;

const MAX_CODE_CHARS = 100_000;
const MAX_TIMEOUT_MS = 60_000;
/** Sandbox create + start (seconds), passed to Daytona.create */
const SANDBOX_CREATE_TIMEOUT_SEC = 180;

const RUN_CODE_FAILURE_MESSAGE = "Failed to run code, please try again later.";

function languageParam(lang: string, codeLanguage: DaytonaSdk["CodeLanguage"]) {
  switch (lang) {
    case "python":
      return codeLanguage.PYTHON;
    case "typescript":
      return codeLanguage.TYPESCRIPT;
    case "javascript":
      return codeLanguage.JAVASCRIPT;
    default:
      return lang;
  }
}

function codeRunOutputOnly(response: DaytonaCodeRunResponse): string {
  const out = response.result || response.artifacts?.stdout || "";
  return out.trimEnd();
}

function createAbortError() {
  const error = new Error("Code execution aborted");
  error.name = "AbortError";
  return error;
}

function isAbortError(error: unknown): error is Error {
  return error instanceof Error && error.name === "AbortError";
}

async function loadDaytonaSdk(): Promise<DaytonaSdk> {
  return import("@daytonaio/sdk");
}

function createDaytonaClient(sdk: DaytonaSdk) {
  const apiKey = process.env.DAYTONA_API_KEY;
  const jwtToken = process.env.DAYTONA_JWT_TOKEN;
  const organizationId = process.env.DAYTONA_ORGANIZATION_ID;
  const apiUrl = process.env.DAYTONA_API_URL;
  const target = process.env.DAYTONA_TARGET;

  if (jwtToken && organizationId) {
    return new sdk.Daytona({
      jwtToken,
      organizationId,
      ...(apiUrl && { apiUrl }),
      ...(target && { target }),
    });
  }

  if (!apiKey) {
    throw new sdk.DaytonaError(
      "Missing DAYTONA_API_KEY (or DAYTONA_JWT_TOKEN + DAYTONA_ORGANIZATION_ID)."
    );
  }

  return new sdk.Daytona({
    apiKey,
    ...(apiUrl && { apiUrl }),
    ...(organizationId && { organizationId }),
    ...(target && { target }),
  });
}

export async function executeRunCodeTool(
  args: unknown,
  signal?: AbortSignal
): Promise<string> {
  if (!process.env.DAYTONA_API_KEY && !(process.env.DAYTONA_JWT_TOKEN && process.env.DAYTONA_ORGANIZATION_ID)) {
    return RUN_CODE_FAILURE_MESSAGE;
  }

  if (!args || typeof args !== "object") {
    return RUN_CODE_FAILURE_MESSAGE;
  }
  const a = args as Record<string, unknown>;
  const code = a.code;
  const language = a.language;
  if (typeof code !== "string") {
    return RUN_CODE_FAILURE_MESSAGE;
  }
  if (code.length > MAX_CODE_CHARS) {
    return RUN_CODE_FAILURE_MESSAGE;
  }

  const lang = typeof language === "string" ? language.toLowerCase() : "";
  if (!["python", "typescript", "javascript"].includes(lang)) {
    return RUN_CODE_FAILURE_MESSAGE;
  }

  let timeoutMs =
    typeof a.timeout_ms === "number" && Number.isFinite(a.timeout_ms)
      ? Math.floor(a.timeout_ms)
      : 30_000;
  timeoutMs = Math.min(Math.max(timeoutMs, 1000), MAX_TIMEOUT_MS);
  const timeoutSec = Math.max(1, Math.ceil(timeoutMs / 1000));

  let env: Record<string, string> | undefined;
  if (a.env !== undefined) {
    if (typeof a.env !== "object" || a.env === null || Array.isArray(a.env)) {
      return RUN_CODE_FAILURE_MESSAGE;
    }
    env = {};
    for (const [k, v] of Object.entries(a.env)) {
      if (typeof v !== "string") {
        return RUN_CODE_FAILURE_MESSAGE;
      }
      env[k] = v;
    }
  }

  let sandbox: DaytonaSandbox | null = null;
  let abortPromise: Promise<never> | null = null;
  let abortHandler: (() => void) | null = null;
  try {
    const sdk = await loadDaytonaSdk();
    const daytona = createDaytonaClient(sdk);

    if (signal?.aborted) {
      throw createAbortError();
    }

    if (signal) {
      abortPromise = new Promise<never>((_, reject) => {
        abortHandler = () => {
          void (async () => {
            try {
              if (sandbox) {
                await sandbox.delete(60);
              }
            } catch (error) {
              console.error("Daytona delete sandbox after abort:", error);
            } finally {
              reject(createAbortError());
            }
          })();
        };

        if (signal.aborted) {
          abortHandler();
          return;
        }

        signal.addEventListener("abort", abortHandler, { once: true });
      });
    }

    sandbox = (await daytona.create(
      {
        language: languageParam(lang, sdk.CodeLanguage),
        ephemeral: true,
      },
      { timeout: SANDBOX_CREATE_TIMEOUT_SEC }
    )) as DaytonaSandbox;
    const codeRunParams = env && Object.keys(env).length > 0 ? { env } : undefined;
    if (signal?.aborted) {
      throw createAbortError();
    }
    const codeRunPromise = sandbox.process.codeRun(code, codeRunParams, timeoutSec);
    const response = abortPromise
      ? await Promise.race([codeRunPromise, abortPromise])
      : await codeRunPromise;
    return formatRunCodeToolSuccess(lang, code, codeRunOutputOnly(response));
  } catch (e) {
    if (isAbortError(e)) {
      throw e;
    }
    console.error("Daytona client config:", e);
    return RUN_CODE_FAILURE_MESSAGE;
  } finally {
    if (signal && abortHandler) {
      signal.removeEventListener("abort", abortHandler);
    }
    if (sandbox) {
      try {
        await sandbox.delete(60);
      } catch (e) {
        console.error("Daytona delete sandbox:", e);
      }
    }
  }
}
