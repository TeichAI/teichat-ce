"use client";

import { useCallback } from "react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import toast from "react-hot-toast";
import { ArtifactData, getLastStreamingArtifact } from "@/components/chat/Artifact";
import {
  normalizeMessageNerdStats,
  type DisplayMessage,
  type TimelineItem,
  type ToolCall,
} from "@/lib/chat-messages";
import { consumeSseDataEvents } from "@/lib/sse";

type StreamableMessage = Pick<
  DisplayMessage,
  | "id"
  | "content"
  | "thinking"
  | "toolCalls"
  | "timeline"
  | "thinkingStartTime"
  | "nerdStats"
  | "isComplete"
>;

interface StreamingMessageRefValue {
  chatId: string | null;
  content: string;
  thinking: string;
  model?: string;
}

interface UseAssistantStreamOptions<TMessage extends StreamableMessage> {
  chatId: string | null;
  setMessages: Dispatch<SetStateAction<TMessage[]>>;
  setChatTitle?: Dispatch<SetStateAction<string | null>>;
  onTitleUpdate?: () => void;
  setIsStreamingArtifact?: Dispatch<SetStateAction<boolean>>;
  setSelectedArtifact?: Dispatch<SetStateAction<ArtifactData | null>>;
  lastStreamingArtifactRef?: MutableRefObject<string | null>;
  assistantMessageIdRef?: MutableRefObject<string | null>;
  streamingMessageRef?: MutableRefObject<StreamingMessageRefValue | null>;
}

interface ConsumeAssistantStreamArgs {
  response: Response;
  messageId: string;
  modelId: string;
  chatIdOverride?: string | null;
  rollback?: () => void;
  replayMode?: boolean;
  initialContent?: string;
  initialThinking?: string[];
  thinkingStartTime?: number;
  onMessageId?: (messageId: string) => void;
}

const YIELD_AFTER_EVENT_COUNT = 20;

function buildArtifactData(content: string) {
  const streamingArtifact = getLastStreamingArtifact(content);
  if (!streamingArtifact) {
    return null;
  }

  return {
    artifact: {
      name: streamingArtifact.name,
      type: streamingArtifact.type,
      content: streamingArtifact.content,
      language: streamingArtifact.type.startsWith("code:")
        ? streamingArtifact.type.split(":")[1]
        : undefined,
    } satisfies ArtifactData,
    key: `${streamingArtifact.name}-${streamingArtifact.type}`,
    isComplete: streamingArtifact.isComplete,
  };
}

export function useAssistantStream<TMessage extends StreamableMessage>(
  options: UseAssistantStreamOptions<TMessage>
) {
  const {
    chatId,
    setMessages,
    setChatTitle,
    onTitleUpdate,
    setIsStreamingArtifact,
    setSelectedArtifact,
    lastStreamingArtifactRef,
    assistantMessageIdRef,
    streamingMessageRef,
  } = options;

  const syncArtifactState = useCallback(
    (content: string) => {
      if (!setIsStreamingArtifact || !setSelectedArtifact || !lastStreamingArtifactRef) {
        return;
      }

      const artifactState = buildArtifactData(content);
      if (!artifactState) {
        return;
      }

      if (!artifactState.isComplete) {
        setIsStreamingArtifact(true);
        setSelectedArtifact(artifactState.artifact);
        lastStreamingArtifactRef.current = artifactState.key;
        return;
      }

      if (lastStreamingArtifactRef.current === artifactState.key) {
        setIsStreamingArtifact(false);
        setSelectedArtifact(artifactState.artifact);
        lastStreamingArtifactRef.current = null;
      }
    },
    [lastStreamingArtifactRef, setIsStreamingArtifact, setSelectedArtifact]
  );

  const consumeAssistantStream = useCallback(
    async ({
      response,
      messageId,
      modelId,
      chatIdOverride,
      rollback,
      replayMode = false,
      initialContent = "",
      initialThinking = [],
      thinkingStartTime = Date.now(),
      onMessageId,
    }: ConsumeAssistantStreamArgs) => {
      const currentChatId = chatIdOverride ?? chatId;
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error("No reader available");
      }

      let assistantMessage = initialContent;
      let thinkingPhases = [...initialThinking];
      let currentThinkingPhase = initialThinking[initialThinking.length - 1] || "";
      let wasThinking = false;
      let toolCallBatch = 0;
      let hasToolCallsInCurrentBatch = false;
      let timelineCounter = 0;
      let currentReasoningTimelineId: string | null = null;
      let currentContentTimelineId: string | null = null;
      const toolCallTimelineMap = new Map<string, string>();
      const nextTimelineId = (prefix: string) => `${messageId}-${prefix}-${timelineCounter++}`;
      let didInitializeFromReplay = !replayMode;
      let processedEventsSinceYield = 0;
      let streamFailed = false;
      let shouldStop = false;

      const maybeYieldAfterEvent = async () => {
        processedEventsSinceYield += 1;
        if (processedEventsSinceYield >= YIELD_AFTER_EVENT_COUNT) {
          processedEventsSinceYield = 0;
          await new Promise<void>((resolve) => {
            window.setTimeout(resolve, 0);
          });
        }
      };

      await consumeSseDataEvents({
        reader,
        decoder,
        shouldContinue: () => !shouldStop,
        onData: async (data) => {
          try {
            const parsed = JSON.parse(data);

            if (parsed.error) {
              toast.error("An error occurred");
              rollback?.();
              streamFailed = true;
              shouldStop = true;
              return;
            }

            if (
              replayMode &&
              !didInitializeFromReplay &&
              parsed.type !== "title_update" &&
              parsed.type !== "message_id"
            ) {
              didInitializeFromReplay = true;
              assistantMessage = "";
              thinkingPhases = [];
              currentThinkingPhase = "";
              wasThinking = false;
              toolCallBatch = 0;
              hasToolCallsInCurrentBatch = false;
              currentReasoningTimelineId = null;
              currentContentTimelineId = null;
              toolCallTimelineMap.clear();

              setMessages((prev) =>
                prev.map((message) =>
                  message.id === messageId
                    ? {
                        ...message,
                        content: "",
                        thinking: [],
                        toolCalls: [],
                        timeline: [],
                        nerdStats: undefined,
                      }
                    : message
                )
              );
            }

            if (parsed.type === "message_id") {
              assistantMessageIdRef && (assistantMessageIdRef.current = parsed.messageId || null);
              onMessageId?.(parsed.messageId);
              await maybeYieldAfterEvent();
              return;
            }

            if (replayMode && parsed.type === "stream_sync") {
              assistantMessage = typeof parsed.content === "string" ? parsed.content : "";
              thinkingPhases = Array.isArray(parsed.thinking)
                ? parsed.thinking.filter((item: unknown): item is string => typeof item === "string")
                : [];
              currentThinkingPhase = "";
              wasThinking = false;
              hasToolCallsInCurrentBatch = false;
              currentReasoningTimelineId = null;
              currentContentTimelineId = null;

              setMessages((prev) =>
                prev.map((message) =>
                  message.id === messageId
                    ? {
                        ...message,
                        content: assistantMessage,
                        thinking: thinkingPhases,
                        toolCalls: Array.isArray(parsed.toolCalls)
                          ? (parsed.toolCalls as ToolCall[])
                          : [],
                        timeline: Array.isArray(parsed.timeline)
                          ? (parsed.timeline as TimelineItem[])
                          : [],
                        nerdStats: normalizeMessageNerdStats(parsed.nerdStats),
                        thinkingStartTime,
                      }
                    : message
                )
              );
              await maybeYieldAfterEvent();
              return;
            }

            if (parsed.type === "nerd_stats") {
              const nerdStats = normalizeMessageNerdStats(parsed.nerdStats);
              setMessages((prev) =>
                prev.map((message) =>
                  message.id === messageId
                    ? {
                        ...message,
                        nerdStats,
                      }
                    : message
                )
              );
              await maybeYieldAfterEvent();
              return;
            }

            if (parsed.type === "tool_call") {
              const toolCallsData = parsed.tool_calls as Array<{
                id: string;
                name: string;
                arguments: string;
              }>;
              const newToolCalls: ToolCall[] = toolCallsData.map((toolCall) => ({
                id: toolCall.id,
                name: toolCall.name,
                arguments: toolCall.arguments,
                isSearching: true,
                batch: toolCallBatch,
              }));
              const timelineItems: TimelineItem[] = newToolCalls.map((toolCall) => {
                const timelineId = nextTimelineId(`tool-${toolCall.id}`);
                toolCallTimelineMap.set(toolCall.id, timelineId);
                return {
                  id: timelineId,
                  type: "tool_call",
                  toolCall,
                };
              });
              hasToolCallsInCurrentBatch = true;
              if (wasThinking) {
                wasThinking = false;
                currentThinkingPhase = "";
              }
              currentReasoningTimelineId = null;
              currentContentTimelineId = null;
              setMessages((prev) =>
                prev.map((message) => {
                  if (message.id !== messageId) {
                    return message;
                  }

                  const existing = message.toolCalls || [];
                  const merged = [...existing];
                  for (const toolCall of newToolCalls) {
                    const existingIndex = merged.findIndex((entry) => entry.id === toolCall.id);
                    if (existingIndex >= 0) {
                      merged[existingIndex] = toolCall;
                    } else {
                      merged.push(toolCall);
                    }
                  }

                  return {
                    ...message,
                    toolCalls: merged,
                    timeline: [...(message.timeline || []), ...timelineItems],
                  };
                })
              );
              await maybeYieldAfterEvent();
              return;
            }

            if (parsed.type === "tool_result") {
              setMessages((prev) =>
                prev.map((message) => {
                  if (message.id !== messageId || !message.toolCalls) {
                    return message;
                  }

                  const timelineItemId = toolCallTimelineMap.get(parsed.tool_call_id);
                  return {
                    ...message,
                    toolCalls: message.toolCalls.map((toolCall) =>
                      toolCall.id === parsed.tool_call_id
                        ? { ...toolCall, isSearching: false, result: parsed.result }
                        : toolCall
                    ),
                    timeline: timelineItemId
                      ? (message.timeline || []).map((item) =>
                          item.id === timelineItemId && item.type === "tool_call" && item.toolCall
                            ? {
                                ...item,
                                toolCall: {
                                  ...item.toolCall,
                                  isSearching: false,
                                  result: parsed.result,
                                },
                              }
                            : item
                        )
                      : message.timeline,
                  };
                })
              );
              await maybeYieldAfterEvent();
              return;
            }

            if (parsed.type === "title_update") {
              setChatTitle?.(parsed.title || "Chat");
              onTitleUpdate?.();
              await maybeYieldAfterEvent();
              return;
            }

            const delta = parsed.choices?.[0]?.delta;
            const reasoning = delta?.reasoning_content;
            if (reasoning) {
              if (!currentReasoningTimelineId) {
                currentReasoningTimelineId = nextTimelineId("reasoning");
                setMessages((prev) =>
                  prev.map((message) =>
                    message.id === messageId
                      ? {
                          ...message,
                          timeline: [
                            ...(message.timeline || []),
                            { id: currentReasoningTimelineId!, type: "reasoning", content: "" },
                          ],
                        }
                      : message
                  )
                );
              }

              currentThinkingPhase += reasoning;
              if (!wasThinking) {
                wasThinking = true;
                if (hasToolCallsInCurrentBatch) {
                  toolCallBatch += 1;
                  hasToolCallsInCurrentBatch = false;
                }
                thinkingPhases.push("");
              }
              thinkingPhases[thinkingPhases.length - 1] = currentThinkingPhase;
              setMessages((prev) =>
                prev.map((message) =>
                  message.id === messageId
                    ? {
                        ...message,
                        thinking: [...thinkingPhases],
                        timeline: (message.timeline || []).map((item) =>
                          item.id === currentReasoningTimelineId && item.type === "reasoning"
                            ? { ...item, content: (item.content || "") + reasoning }
                            : item
                        ),
                      }
                    : message
                )
              );
              await maybeYieldAfterEvent();
            }

            const content = delta?.content;
            if (content) {
              if (!currentContentTimelineId) {
                currentContentTimelineId = nextTimelineId("content");
                setMessages((prev) =>
                  prev.map((message) =>
                    message.id === messageId
                      ? {
                          ...message,
                          timeline: [
                            ...(message.timeline || []),
                            { id: currentContentTimelineId!, type: "content", content: "" },
                          ],
                        }
                      : message
                  )
                );
              }

              assistantMessage += content;
              if (streamingMessageRef) {
                streamingMessageRef.current = {
                  chatId: currentChatId,
                  content: assistantMessage,
                  thinking: thinkingPhases.join("\n"),
                  model: modelId,
                };
              }
              setMessages((prev) =>
                prev.map((message) =>
                  message.id === messageId
                    ? {
                        ...message,
                        content: assistantMessage,
                        timeline: (message.timeline || []).map((item) =>
                          item.id === currentContentTimelineId && item.type === "content"
                            ? { ...item, content: (item.content || "") + content }
                            : item
                        ),
                      }
                    : message
                )
              );
              syncArtifactState(assistantMessage);
              await maybeYieldAfterEvent();
            }
          } catch {
            // Skip invalid JSON.
          }
        },
      });

      if (setIsStreamingArtifact) {
        setIsStreamingArtifact(false);
      }
      if (streamingMessageRef) {
        streamingMessageRef.current = null;
      }
      if (assistantMessageIdRef) {
        assistantMessageIdRef.current = null;
      }

      return { streamFailed };
    },
    [
      assistantMessageIdRef,
      chatId,
      onTitleUpdate,
      setChatTitle,
      setIsStreamingArtifact,
      setMessages,
      streamingMessageRef,
      syncArtifactState,
    ]
  );

  return {
    consumeAssistantStream,
  };
}
