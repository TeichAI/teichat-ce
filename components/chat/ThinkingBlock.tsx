"use client";

import { useState } from "react";
import { ChevronDown, Brain, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface ThinkingBlockProps {
  thinking: string;
  isStreaming?: boolean;
}

export function ThinkingBlock({ thinking, isStreaming = false }: ThinkingBlockProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="my-3 rounded-lg border border-purple-500/20 bg-purple-500/5 overflow-hidden">
      {/* Header - always visible */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-purple-500/10 transition-colors"
      >
        <Brain className="w-4 h-4 text-purple-400 flex-shrink-0" />
        <span className="text-purple-300 font-medium">
          {isStreaming ? (
            <span className="flex items-center gap-2">
              <Loader2 className="w-3 h-3 animate-spin" />
              Thinking
            </span>
          ) : (
            "Thought"
          )}
        </span>
        <ChevronDown
          className={cn(
            "w-4 h-4 text-purple-400 ml-auto transition-transform duration-200",
            isExpanded && "rotate-180"
          )}
        />
      </button>

      {/* Expandable content */}
      <div
        className={cn(
          "overflow-hidden transition-all duration-300 ease-in-out",
          isExpanded ? "max-h-[500px] opacity-100" : "max-h-0 opacity-0"
        )}
      >
        <div className="px-3 pb-3 border-t border-purple-500/20">
          <MarkdownRenderer
            content={thinking || "..."}
            className="mt-2 max-h-[400px] overflow-y-auto text-muted-foreground"
          />
        </div>
      </div>
    </div>
  );
}

// Helper to parse thinking content from stored messages with <think> tags
export function parseThinkingFromContent(content: string): { thinking: string[] | null; mainContent: string } {
  const thinkBlocks: string[] = [];
  const mainContent = content.replace(/<think>([\s\S]*?)<\/think>\s*\n*/g, (_, block) => {
    const trimmed = block.trim();
    if (trimmed) thinkBlocks.push(trimmed);
    return "";
  }).trim();
  return {
    thinking: thinkBlocks.length > 0 ? thinkBlocks : null,
    mainContent,
  };
}
