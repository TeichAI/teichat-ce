import type { ChatAttachment } from "@/lib/chat";

export interface ToolCall {
  id: string;
  name: string;
  arguments: string;
  result?: string;
  isSearching?: boolean;
  batch?: number;
}

export interface MessageNerdStats {
  ttftMs?: number;
  tokensPerSecond?: number;
  completionTokens?: number;
}

export interface TimelineItem {
  id: string;
  type: "reasoning" | "content" | "tool_call";
  content?: string;
  toolCall?: ToolCall;
}

export interface DisplayMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  model?: string;
  thinking?: string[];
  thinkingStartTime?: number;
  toolCalls?: ToolCall[];
  timeline?: TimelineItem[];
  nerdStats?: MessageNerdStats;
  isComplete?: boolean;
  attachments?: ChatAttachment[];
  branchIndex?: number;
  branchCount?: number;
  siblingMessageIds?: string[];
}

interface DbToolCallNew {
  id: string;
  name: string;
  arguments: string;
  result?: string;
}

interface DbToolCallOld {
  id: string;
  type: string;
  function: { name: string; arguments: string };
}

type DbToolCall = DbToolCallNew | DbToolCallOld;

interface DbTimelineItem {
  id: string;
  type: "reasoning" | "content" | "tool_call";
  content?: string;
  toolCall?: {
    id: string;
    name: string;
    arguments: string;
    result?: string;
    isSearching?: boolean;
    batch?: number;
  };
}

interface RawMessage {
  id: string;
  role: string;
  content: string;
  parentMessageId?: string | null;
  model?: string | null;
  toolCalls?: unknown;
  timeline?: unknown;
  nerdStats?: unknown;
  isComplete?: boolean;
  attachments?: ChatAttachment[];
  branchIndex?: number;
  branchCount?: number;
  siblingMessageIds?: string[];
}

export function normalizeMessageNerdStats(value: unknown): MessageNerdStats | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  const ttftMs =
    typeof record.ttftMs === "number" && Number.isFinite(record.ttftMs)
      ? Math.max(0, Math.round(record.ttftMs))
      : undefined;
  const tokensPerSecond =
    typeof record.tokensPerSecond === "number" && Number.isFinite(record.tokensPerSecond)
      ? Math.max(0, Number(record.tokensPerSecond.toFixed(2)))
      : undefined;
  const completionTokens =
    typeof record.completionTokens === "number" && Number.isFinite(record.completionTokens)
      ? Math.max(0, Math.round(record.completionTokens))
      : undefined;

  if (
    ttftMs === undefined &&
    tokensPerSecond === undefined &&
    completionTokens === undefined
  ) {
    return undefined;
  }

  return {
    ttftMs,
    tokensPerSecond,
    completionTokens,
  };
}

function normalizeToolCalls(toolCalls: unknown): ToolCall[] | undefined {
  if (!Array.isArray(toolCalls)) {
    return undefined;
  }

  const normalized = toolCalls.flatMap((toolCall) => {
    if (!toolCall || typeof toolCall !== "object") {
      return [];
    }

    if ("function" in toolCall && toolCall.function) {
      return [{
        id: toolCall.id,
        name: toolCall.function.name,
        arguments: toolCall.function.arguments,
        isSearching: false,
      }];
    }

    const newToolCall = toolCall as DbToolCallNew & { batch?: number };

    return [{
      id: newToolCall.id,
      name: newToolCall.name,
      arguments: newToolCall.arguments,
      result: newToolCall.result,
      isSearching: false,
      batch: newToolCall.batch,
    }];
  });

  return normalized.length > 0 ? normalized : undefined;
}

function parseStoredAssistantContent(content: string): { thinking: string[]; mainContent: string } {
  const thinking: string[] = [];
  const mainContent = content.replace(/<think>([\s\S]*?)<\/think>\s*\n*/g, (_, block) => {
    const trimmed = block.trim();
    if (trimmed) {
      thinking.push(trimmed);
    }
    return "";
  }).trim();

  return { thinking, mainContent };
}

function shouldUseTimeline(
  content: string,
  timeline: DbTimelineItem[],
  toolCalls?: ToolCall[]
): boolean {
  const stored = parseStoredAssistantContent(content);
  const timelineThinking = timeline
    .filter((item) => item.type === "reasoning")
    .map((item) => item.content?.trim())
    .filter((item): item is string => Boolean(item));
  const timelineContent = timeline
    .filter((item) => item.type === "content")
    .map((item) => item.content || "")
    .join("")
    .trim();

  if (stored.thinking.length !== timelineThinking.length) {
    return false;
  }

  if (stored.thinking.some((block, index) => block !== timelineThinking[index])) {
    return false;
  }

  if (stored.mainContent !== timelineContent) {
    return false;
  }

  if (!toolCalls || toolCalls.length === 0) {
    return true;
  }

  const timelineToolCalls = new Map(
    timeline
      .filter((item) => item.type === "tool_call" && item.toolCall)
      .map((item) => [item.toolCall!.id, item.toolCall!] as const)
  );

  return toolCalls.every((toolCall) => {
    const timelineToolCall = timelineToolCalls.get(toolCall.id);

    if (!timelineToolCall) {
      return false;
    }

    return timelineToolCall.name === toolCall.name &&
      timelineToolCall.arguments === toolCall.arguments &&
      (timelineToolCall.result || undefined) === (toolCall.result || undefined);
  });
}

export function toDisplayMessages(messages: RawMessage[]): DisplayMessage[] {
  return messages
    .filter((message) => message.role === "user" || message.role === "assistant")
    .map((message) => {
      const toolCalls = normalizeToolCalls(message.toolCalls);
      const rawTimeline = Array.isArray(message.timeline)
        ? (message.timeline as DbTimelineItem[])
        : undefined;

      return {
        id: message.id,
        role: message.role as "user" | "assistant",
        content: message.content,
        model: message.model || undefined,
        isComplete: message.isComplete,
        attachments: message.attachments,
        branchIndex: message.branchIndex,
        branchCount: message.branchCount,
        siblingMessageIds: message.siblingMessageIds,
        nerdStats: normalizeMessageNerdStats(message.nerdStats),
        timeline: rawTimeline && shouldUseTimeline(message.content, rawTimeline, toolCalls)
          ? rawTimeline
          : undefined,
        toolCalls,
      };
    });
}
