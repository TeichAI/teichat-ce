"use client";

import { useState } from "react";
import { ChevronDown, Globe, Loader2, Check, Terminal } from "lucide-react";
import { parseRunCodeToolResult } from "@/lib/code-tool-shared";
import { cn } from "@/lib/utils";
import { CodeBlock } from "./CodeBlock";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface ToolCallBlockProps {
  name: string;
  query?: string;
  /** Shown for non-search tools (e.g. run_code language + line preview) */
  subtitle?: string;
  result?: string;
  isSearching?: boolean;
}

export function getToolCallDisplay(
  name: string,
  argumentsJson: string
): { query?: string; subtitle?: string } {
  try {
    const args = JSON.parse(argumentsJson);
    if (name === "search") {
      return { query: typeof args.query === "string" ? args.query : "" };
    }
    if (name === "run_code") {
      const lang = typeof args.language === "string" ? args.language : "";
      const code = typeof args.code === "string" ? args.code : "";
      const firstNonEmpty =
        code
          .split("\n")
          .map((l: string) => l.trim())
          .find((l: string) => l.length > 0) || "";
      const truncated =
        firstNonEmpty.length > 80 ? `${firstNonEmpty.slice(0, 80)}…` : firstNonEmpty;
      const subtitle = [lang, truncated].filter(Boolean).join(": ");
      return subtitle ? { subtitle } : {};
    }
  } catch {
    /* ignore */
  }
  return {};
}

export function ToolCallBlock({
  name,
  query,
  subtitle,
  result,
  isSearching = false,
}: ToolCallBlockProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const getIcon = () => {
    if (name === "run_code") {
      return <Terminal className="w-4 h-4 text-amber-400/90 flex-shrink-0" />;
    }
    return <Globe className="w-4 h-4 text-blue-400 flex-shrink-0" />;
  };

  const getTitle = () => {
    if (name === "search") {
      if (isSearching) {
        return (
          <span className="flex items-center gap-2">
            <Loader2 className="w-3 h-3 animate-spin" />
            Searching the web...
          </span>
        );
      }
      return (
        <span className="flex items-center gap-2">
          <Check className="w-3 h-3 text-green-400" />
          Searched the web
        </span>
      );
    }
    if (name === "run_code") {
      if (isSearching) {
        return (
          <span className="flex items-center gap-2">
            <Loader2 className="w-3 h-3 animate-spin" />
            Running code...
          </span>
        );
      }
      return (
        <span className="flex items-center gap-2">
          <Check className="w-3 h-3 text-green-400" />
          Ran code
        </span>
      );
    }
    return isSearching ? "Running tool..." : "Tool completed";
  };

  const borderAccent =
    name === "run_code"
      ? "border-amber-500/25 bg-amber-500/5"
      : "border-blue-500/20 bg-blue-500/5";
  const headerHover =
    name === "run_code" ? "hover:bg-amber-500/10" : "hover:bg-blue-500/10";
  const titleColor = name === "run_code" ? "text-amber-200/90" : "text-blue-300";
  const mutedColor = name === "run_code" ? "text-amber-200/50" : "text-blue-300/60";
  const chevronColor = name === "run_code" ? "text-amber-400/80" : "text-blue-400";

  const detail = query || subtitle;
  const runCodeParsed =
    name === "run_code" && result ? parseRunCodeToolResult(result) : null;
  const truncatedResult =
    result && result.length > 2000 ? `${result.substring(0, 2000)}...` : result;
  const monoClass =
    "whitespace-pre-wrap break-words rounded-md bg-black/20 p-3 text-sm text-muted-foreground";
  const monoFont = {
    fontFamily: "var(--font-jetbrains-mono), 'JetBrains Mono', monospace",
  } as const;

  return (
    <div className={cn("my-3 rounded-lg border overflow-hidden", borderAccent)}>
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className={cn(
          "w-full flex items-center gap-2 px-3 py-2 text-sm transition-colors",
          headerHover
        )}
      >
        {getIcon()}
        <span className={cn("font-medium", titleColor)}>{getTitle()}</span>
        {detail && (
          <span className={cn("text-xs truncate max-w-[200px]", mutedColor)}>
            {query ? `“${query}”` : detail}
          </span>
        )}
        <ChevronDown
          className={cn(
            "w-4 h-4 ml-auto transition-transform duration-200",
            chevronColor,
            isExpanded && "rotate-180"
          )}
        />
      </button>

      <div
        className={cn(
          "overflow-hidden transition-all duration-300 ease-in-out",
          isExpanded ? "max-h-[500px] opacity-100" : "max-h-0 opacity-0"
        )}
      >
        <div
          className={cn(
            "px-3 pb-3 border-t",
            name === "run_code" ? "border-amber-500/20" : "border-blue-500/20"
          )}
        >
          {truncatedResult && (
            name === "run_code" ? (
              runCodeParsed ? (
                <div className="mt-2 space-y-3">
                  <CodeBlock
                    language={runCodeParsed.language}
                    className="my-0 [&>div]:max-h-[280px]"
                  >
                    {runCodeParsed.code}
                  </CodeBlock>
                  <div className="rounded-xl border border-[#222226] bg-[#0d0d0f] overflow-hidden">
                    <div className="flex items-center px-4 py-2 border-b border-[#222226]/50 bg-[#0d0d0f]/95">
                      <span className="text-xs font-medium text-[#6b6b70]">output</span>
                    </div>
                    <pre
                      className="max-h-[220px] overflow-y-auto p-4 text-sm text-[#e0e0e0]/90 whitespace-pre-wrap break-words"
                      style={monoFont}
                    >
                      {runCodeParsed.output.length > 2000
                        ? `${runCodeParsed.output.substring(0, 2000)}...`
                        : runCodeParsed.output}
                    </pre>
                  </div>
                </div>
              ) : (
                <pre className={cn("mt-2 max-h-[400px] overflow-y-auto", monoClass)} style={monoFont}>
                  {truncatedResult}
                </pre>
              )
            ) : (
              <MarkdownRenderer
                content={truncatedResult}
                className="mt-2 max-h-[400px] overflow-y-auto text-muted-foreground"
              />
            )
          )}
          {isSearching && !result && (
            <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
              <div className="flex gap-1">
                <div
                  className="w-1.5 h-1.5 rounded-full bg-blue-400/60 animate-bounce"
                  style={{ animationDelay: "0ms" }}
                />
                <div
                  className="w-1.5 h-1.5 rounded-full bg-blue-400/60 animate-bounce"
                  style={{ animationDelay: "150ms" }}
                />
                <div
                  className="w-1.5 h-1.5 rounded-full bg-blue-400/60 animate-bounce"
                  style={{ animationDelay: "300ms" }}
                />
              </div>
              <span>Working...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
