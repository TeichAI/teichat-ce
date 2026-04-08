import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { StoredTimelineItem, StoredToolCall } from "@/lib/chat-completions";
import { conflict } from "@/lib/api";
import type { MessageNerdStats } from "@/lib/chat-messages";
import { normalizeMessageNerdStats } from "@/lib/chat-messages";

const ACTIVE_STREAM_HEARTBEAT_MS = 30_000;
const ATTACH_POLL_INTERVAL_MS = 350;
const CANCELLATION_CHECK_INTERVAL_MS = 250;
const STREAM_HEARTBEAT_INTERVAL_MS = 5_000;

type StreamMessageRecord = {
  id: string;
  chatId: string;
  content: string;
  model: string | null;
  nerdStats: unknown | null;
  toolCalls: unknown | null;
  timeline: unknown | null;
  isComplete: boolean;
  cancelRequested: boolean;
  streamHeartbeatAt: Date | null;
};

export interface StreamSnapshot {
  chatId: string;
  messageId: string;
  model: string;
  content: string;
  thinking: string[];
  nerdStats?: MessageNerdStats;
  toolCalls: StoredToolCall[];
  timeline: StoredTimelineItem[];
  isComplete: boolean;
  cancelRequested: boolean;
  streamHeartbeatAt: Date | null;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildAssistantContent(content: string, thinkingPhases: string[]) {
  const nonEmptyThinking = thinkingPhases.filter((phase) => phase.trim());
  if (nonEmptyThinking.length === 0) {
    return content;
  }

  const thinkBlocks = nonEmptyThinking.map((phase) => `<think>${phase}</think>`).join("\n\n");
  return `${thinkBlocks}\n\n${content}`;
}

function parseAssistantContent(content: string) {
  const thinking: string[] = [];
  const mainContent = content.replace(/<think>([\s\S]*?)<\/think>\s*\n*/g, (_, block) => {
    const trimmed = block.trim();
    if (trimmed) {
      thinking.push(trimmed);
    }
    return "";
  }).trim();

  return {
    thinking,
    content: mainContent,
  };
}

function normalizeStoredToolCalls(toolCalls: unknown | null): StoredToolCall[] {
  if (!Array.isArray(toolCalls)) {
    return [];
  }

  return toolCalls.flatMap((item) => {
    if (!item || typeof item !== "object") {
      return [];
    }

    const record = item as Record<string, unknown>;
    if (record.function && typeof record.function === "object") {
      const fn = record.function as Record<string, unknown>;
      return [{
        id: typeof record.id === "string" ? record.id : "",
        name: typeof fn.name === "string" ? fn.name : "",
        arguments: typeof fn.arguments === "string" ? fn.arguments : "",
      }];
    }

    return [{
      id: typeof record.id === "string" ? record.id : "",
      name: typeof record.name === "string" ? record.name : "",
      arguments: typeof record.arguments === "string" ? record.arguments : "",
      result: typeof record.result === "string" ? record.result : undefined,
      batch: typeof record.batch === "number" ? record.batch : undefined,
    }];
  });
}

function normalizeStoredTimeline(timeline: unknown | null): StoredTimelineItem[] {
  if (!Array.isArray(timeline)) {
    return [];
  }

  return timeline.flatMap((item) => {
    if (!item || typeof item !== "object") {
      return [];
    }

    const record = item as Record<string, unknown>;
    const type = record.type;
    if (type !== "reasoning" && type !== "content" && type !== "tool_call") {
      return [];
    }

    const normalized: StoredTimelineItem = {
      id: typeof record.id === "string" ? record.id : "",
      type,
    };

    if (typeof record.content === "string") {
      normalized.content = record.content;
    }

    if (record.toolCall && typeof record.toolCall === "object") {
      const toolCallRecord = record.toolCall as Record<string, unknown>;
      normalized.toolCall = {
        id: typeof toolCallRecord.id === "string" ? toolCallRecord.id : "",
        name: typeof toolCallRecord.name === "string" ? toolCallRecord.name : "",
        arguments:
          typeof toolCallRecord.arguments === "string" ? toolCallRecord.arguments : "",
        result: typeof toolCallRecord.result === "string" ? toolCallRecord.result : undefined,
        batch: typeof toolCallRecord.batch === "number" ? toolCallRecord.batch : undefined,
      };
    }

    return [normalized];
  });
}

function toStreamSnapshot(message: StreamMessageRecord): StreamSnapshot {
  const parsedContent = parseAssistantContent(message.content);

  return {
    chatId: message.chatId,
    messageId: message.id,
    model: message.model || "",
    content: parsedContent.content,
    thinking: parsedContent.thinking,
    nerdStats: normalizeMessageNerdStats(message.nerdStats),
    toolCalls: normalizeStoredToolCalls(message.toolCalls),
    timeline: normalizeStoredTimeline(message.timeline),
    isComplete: message.isComplete,
    cancelRequested: message.cancelRequested,
    streamHeartbeatAt: message.streamHeartbeatAt,
  };
}

function serializeSnapshot(snapshot: StreamSnapshot) {
  return JSON.stringify({
    content: snapshot.content,
    thinking: snapshot.thinking,
    nerdStats: snapshot.nerdStats,
    toolCalls: snapshot.toolCalls,
    timeline: snapshot.timeline,
    isComplete: snapshot.isComplete,
    cancelRequested: snapshot.cancelRequested,
  });
}

async function getMessageSnapshotById(messageId: string): Promise<StreamSnapshot | null> {
  const message = await prisma.message.findUnique({
    where: { id: messageId },
    select: {
      id: true,
      chatId: true,
      content: true,
      model: true,
      nerdStats: true,
      toolCalls: true,
      timeline: true,
      isComplete: true,
      cancelRequested: true,
      streamHeartbeatAt: true,
    },
  });

  return message ? toStreamSnapshot(message) : null;
}

export async function getActiveStreamSnapshot(chatId: string): Promise<StreamSnapshot | null> {
  const activeSince = new Date(Date.now() - ACTIVE_STREAM_HEARTBEAT_MS);
  const message = await prisma.message.findFirst({
    where: {
      chatId,
      role: "assistant",
      isComplete: false,
      cancelRequested: false,
      streamHeartbeatAt: {
        gte: activeSince,
      },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      chatId: true,
      content: true,
      model: true,
      nerdStats: true,
      toolCalls: true,
      timeline: true,
      isComplete: true,
      cancelRequested: true,
      streamHeartbeatAt: true,
    },
  });

  return message ? toStreamSnapshot(message) : null;
}

export async function createStreamAttachResponse(chatId: string) {
  const initialSnapshot = await getActiveStreamSnapshot(chatId);
  if (!initialSnapshot) {
    throw conflict("No active stream to resume");
  }

  const encoder = new TextEncoder();
  let cancelled = false;

  const stream = new ReadableStream({
    start(controller) {
      const sendChunk = (payload: Record<string, unknown> | string) => {
        const data = typeof payload === "string" ? payload : JSON.stringify(payload);
        controller.enqueue(encoder.encode(`data: ${data}\n\n`));
      };

      let lastSerializedSnapshot = "";

      const emitSnapshot = (snapshot: StreamSnapshot) => {
        const serializedSnapshot = serializeSnapshot(snapshot);
        if (serializedSnapshot === lastSerializedSnapshot) {
          return;
        }

        lastSerializedSnapshot = serializedSnapshot;
        sendChunk({
          type: "stream_sync",
          messageId: snapshot.messageId,
          content: snapshot.content,
          thinking: snapshot.thinking,
          nerdStats: snapshot.nerdStats,
          toolCalls: snapshot.toolCalls,
          timeline: snapshot.timeline,
        });
      };

      void (async () => {
        try {
          sendChunk({
            type: "message_id",
            messageId: initialSnapshot.messageId,
          });
          emitSnapshot(initialSnapshot);

          while (!cancelled) {
            const snapshot = await getMessageSnapshotById(initialSnapshot.messageId);
            if (!snapshot) {
              sendChunk("[DONE]");
              controller.close();
              return;
            }

            emitSnapshot(snapshot);

            if (snapshot.isComplete || snapshot.cancelRequested) {
              sendChunk("[DONE]");
              controller.close();
              return;
            }

            await sleep(ATTACH_POLL_INTERVAL_MS);
          }
        } catch (error) {
          console.error("Attach stream error:", error);
          try {
            controller.close();
          } catch {
            // Controller already closed.
          }
        }
      })();
    },
    cancel() {
      cancelled = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

export function startStreamHeartbeat(
  messageId: string,
  intervalMs = STREAM_HEARTBEAT_INTERVAL_MS
) {
  let stopped = false;

  const sendHeartbeat = async () => {
    if (stopped) {
      return;
    }

    try {
      await prisma.message.update({
        where: { id: messageId },
        data: {
          streamHeartbeatAt: new Date(),
        },
      });
    } catch (error) {
      console.error("Failed to refresh stream heartbeat:", error);
    }
  };

  void sendHeartbeat();
  const interval = setInterval(() => {
    void sendHeartbeat();
  }, intervalMs);
  interval.unref?.();

  return {
    stop() {
      stopped = true;
      clearInterval(interval);
    },
  };
}

export async function markStreamStarted(messageId: string, model: string) {
  await prisma.message.update({
    where: { id: messageId },
    data: {
      model,
      isComplete: false,
      cancelRequested: false,
      streamHeartbeatAt: new Date(),
    },
  });
}

export async function persistStreamSnapshot(args: {
  messageId: string;
  content: string;
  thinkingPhases: string[];
  nerdStats?: MessageNerdStats;
  toolCalls?: StoredToolCall[];
  timeline?: StoredTimelineItem[];
  isComplete?: boolean;
  clearTimeline?: boolean;
}) {
  const fullContent = buildAssistantContent(args.content, args.thinkingPhases);

  await prisma.message.update({
    where: { id: args.messageId },
    data: {
      content: fullContent,
      nerdStats:
        args.nerdStats !== undefined
          ? (args.nerdStats as unknown as Prisma.InputJsonValue)
          : undefined,
      toolCalls:
        args.toolCalls !== undefined
          ? args.toolCalls.length > 0
            ? (args.toolCalls as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull
          : undefined,
      timeline: args.clearTimeline
        ? Prisma.DbNull
        : args.timeline !== undefined
          ? args.timeline.length > 0
            ? (args.timeline as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull
          : undefined,
      isComplete: args.isComplete,
      cancelRequested: args.isComplete ? false : undefined,
      streamHeartbeatAt: args.isComplete ? null : new Date(),
    },
  });
}

export async function requestStreamCancellation(chatId: string) {
  const message = await prisma.message.findFirst({
    where: {
      chatId,
      role: "assistant",
      isComplete: false,
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      chatId: true,
      content: true,
      model: true,
      nerdStats: true,
      toolCalls: true,
      timeline: true,
      isComplete: true,
      cancelRequested: true,
      streamHeartbeatAt: true,
    },
  });

  if (!message) {
    return null;
  }

  await prisma.message.update({
    where: { id: message.id },
    data: {
      cancelRequested: true,
      streamHeartbeatAt: new Date(),
    },
  });

  return toStreamSnapshot({
    ...message,
    cancelRequested: true,
    streamHeartbeatAt: new Date(),
  });
}

export function createCancellationMonitor(messageId: string) {
  let cancelled = false;

  const checkForCancellation = async () => {
    try {
      const message = await prisma.message.findUnique({
        where: { id: messageId },
        select: {
          isComplete: true,
          cancelRequested: true,
        },
      });

      cancelled = !message || message.isComplete || message.cancelRequested;
    } catch (error) {
      console.error("Failed to check stream cancellation:", error);
    }
  };

  void checkForCancellation();
  const interval = setInterval(() => {
    void checkForCancellation();
  }, CANCELLATION_CHECK_INTERVAL_MS);
  interval.unref?.();

  return {
    isCancelled: () => cancelled,
    stop() {
      clearInterval(interval);
    },
  };
}
