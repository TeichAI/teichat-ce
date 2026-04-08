import type { Config } from "@/lib/config";
import { prisma } from "@/lib/db";
import { RUN_CODE_TOOL, executeRunCodeTool } from "@/lib/code-tool";
import {
  executeSearchTool,
  generateChatTitle,
  type StoredTimelineItem,
  type ToolCall,
} from "@/lib/chat-completions";
import type { MessageNerdStats } from "@/lib/chat-messages";
import {
  createCancellationMonitor,
  persistStreamSnapshot,
  startStreamHeartbeat,
} from "@/lib/chat-stream";
import { consumeSseDataEvents } from "@/lib/sse";

interface TitleGenerationArgs {
  isNewChat: boolean;
  userMessage: string;
  config: Config;
}

interface RunChatGenerationArgs {
  controller: ReadableStreamDefaultController;
  isClientConnected: () => boolean;
  messagesWithSystem: Array<Record<string, unknown>>;
  requestBody: Record<string, unknown>;
  selectedEndpoint: { url: string };
  headers: HeadersInit;
  chatId: string | null;
  assistantMessageId: string | null;
  model: string;
  encoder: TextEncoder;
  decoder: TextDecoder;
  userId: string | null;
  titleGeneration?: TitleGenerationArgs;
  onChunk?: (chunk: string) => void;
}

function createAbortError() {
  const error = new Error("Generation aborted");
  error.name = "AbortError";
  return error;
}

function isAbortError(error: unknown): error is Error {
  return error instanceof Error && error.name === "AbortError";
}

export async function runChatGeneration(args: RunChatGenerationArgs) {
  const {
    controller,
    isClientConnected,
    messagesWithSystem,
    requestBody,
    selectedEndpoint,
    headers,
    chatId,
    assistantMessageId,
    model,
    encoder,
    decoder,
    userId,
    titleGeneration,
    onChunk,
  } = args;

  let currentMessages = [...messagesWithSystem];
  let continueLoop = true;
  let accumulatedToolCalls: Array<{
    id: string;
    name: string;
    arguments: string;
    result: string;
    batch: number;
  }> = [];

  let assistantMessage = "";
  let thinkingPhases: string[] = [];
  let currentThinkingPhase = "";
  let wasThinking = false;
  let generationFailed = false;
  let toolCallBatch = 0;
  let timeline: StoredTimelineItem[] = [];
  let timelineCounter = 0;
  let currentReasoningTimelineId: string | null = null;
  let currentContentTimelineId: string | null = null;
  let generationPromptTokens = 0;
  let generationCompletionTokens = 0;
  let generationTotalTokens = 0;
  const generationStartedAt = Date.now();
  let firstTokenAt: number | null = null;
  let totalStreamingDurationMs = 0;
  const nextTimelineId = (prefix: string) =>
    assistantMessageId ? `${assistantMessageId}-${prefix}-${timelineCounter++}` : `${prefix}-${timelineCounter++}`;

  const recordFirstToken = (timestamp = Date.now()) => {
    if (firstTokenAt === null) {
      firstTokenAt = timestamp;
    }
  };

  const buildNerdStats = (options?: { includeTps?: boolean }): MessageNerdStats | undefined => {
    const ttftMs =
      firstTokenAt !== null
        ? Math.max(0, Math.round(firstTokenAt - generationStartedAt))
        : undefined;
    const completionTokens = generationCompletionTokens > 0 ? generationCompletionTokens : undefined;
    const tokensPerSecond =
      options?.includeTps &&
      completionTokens !== undefined &&
      totalStreamingDurationMs > 0
        ? Number((completionTokens / (totalStreamingDurationMs / 1000)).toFixed(2))
        : undefined;

    if (
      ttftMs === undefined &&
      completionTokens === undefined &&
      tokensPerSecond === undefined
    ) {
      return undefined;
    }

    return {
      ttftMs,
      completionTokens,
      tokensPerSecond,
    };
  };

  const pushChunk = (chunk: string) => {
    if (isClientConnected()) {
      try {
        controller.enqueue(encoder.encode(chunk));
      } catch {
        // Controller closed.
      }
    }

    onChunk?.(chunk);
  };

  let titleGenerationPromise: Promise<void> | null = null;
  if (titleGeneration?.isNewChat && chatId) {
    titleGenerationPromise = generateChatTitle(
      titleGeneration.userMessage,
      chatId,
      titleGeneration.config
    )
      .then((title) => {
        if (!title) {
          return;
        }

        pushChunk(
          `data: ${JSON.stringify({
            type: "title_update",
            title,
          })}\n\n`
        );
      })
      .catch((error) => {
        console.error("Title generation failed:", error);
      });
  }

  let lastDbUpdate = Date.now();
  const DB_UPDATE_INTERVAL = 750;

  const updateDb = async (force = false) => {
    if (!assistantMessageId) {
      return;
    }

    const now = Date.now();
    if (!force && now - lastDbUpdate < DB_UPDATE_INTERVAL) {
      return;
    }
    lastDbUpdate = now;

    try {
      await persistStreamSnapshot({
        messageId: assistantMessageId,
        content: assistantMessage,
        thinkingPhases,
        nerdStats: buildNerdStats(),
        toolCalls: accumulatedToolCalls,
        timeline,
      });
    } catch (error) {
      console.error("Failed to update message in DB:", error);
    }
  };

  const cancellationMonitor = assistantMessageId
    ? createCancellationMonitor(assistantMessageId)
    : null;
  const streamHeartbeat = assistantMessageId
    ? startStreamHeartbeat(assistantMessageId)
    : null;

  const runToolWithCancellation = async <T>(
    executor: (signal: AbortSignal) => Promise<T>
  ): Promise<T> => {
    if (!cancellationMonitor) {
      return executor(new AbortController().signal);
    }

    if (cancellationMonitor.isCancelled()) {
      throw createAbortError();
    }

    const abortController = new AbortController();
    const interval = setInterval(() => {
      if (cancellationMonitor.isCancelled()) {
        abortController.abort();
      }
    }, 100);
    interval.unref?.();

    try {
      return await executor(abortController.signal);
    } finally {
      clearInterval(interval);
    }
  };

  try {
    while (continueLoop) {
      if (cancellationMonitor?.isCancelled()) {
        generationFailed = true;
        break;
      }

      continueLoop = false;

      const currentRequestBody = {
        ...requestBody,
        messages: currentMessages,
      };
      let requestFirstTokenAt: number | null = null;

      const response = await fetch(`${selectedEndpoint.url}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify(currentRequestBody),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error("AI API error:", errorText);
        pushChunk(`data: ${JSON.stringify({ error: "An error occurred" })}\n\n`);
        generationFailed = true;
        break;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        generationFailed = true;
        break;
      }

      let toolCalls: ToolCall[] = [];
      let requestPromptTokens = 0;
      let requestCompletionTokens = 0;
      let requestTotalTokens = 0;

      try {
        await consumeSseDataEvents({
          reader,
          decoder,
          shouldContinue: () => !(cancellationMonitor?.isCancelled()),
          onData: async (data) => {
            try {
              const parsed = JSON.parse(data);
              const delta = parsed.choices?.[0]?.delta;
              const usage = parsed.usage;

              if (usage && typeof usage === "object") {
                const promptTokens =
                  typeof usage.prompt_tokens === "number" && Number.isFinite(usage.prompt_tokens)
                    ? Math.max(0, Math.floor(usage.prompt_tokens))
                    : 0;
                const completionTokens =
                  typeof usage.completion_tokens === "number" && Number.isFinite(usage.completion_tokens)
                    ? Math.max(0, Math.floor(usage.completion_tokens))
                    : 0;
                const reportedTotalTokens =
                  typeof usage.total_tokens === "number" && Number.isFinite(usage.total_tokens)
                    ? Math.max(0, Math.floor(usage.total_tokens))
                    : 0;
                const computedTotalTokens = promptTokens + completionTokens;
                const totalTokens = reportedTotalTokens > 0 ? reportedTotalTokens : computedTotalTokens;

                requestPromptTokens = Math.max(requestPromptTokens, promptTokens);
                requestCompletionTokens = Math.max(requestCompletionTokens, completionTokens);
                requestTotalTokens = Math.max(requestTotalTokens, totalTokens);
              }

              const reasoning = delta?.reasoning_content || delta?.reasoning || delta?.thinking;
              if (reasoning) {
                const eventTimestamp = Date.now();
                recordFirstToken(eventTimestamp);
                requestFirstTokenAt ??= eventTimestamp;
                if (!currentReasoningTimelineId) {
                  currentReasoningTimelineId = nextTimelineId("reasoning");
                  timeline.push({
                    id: currentReasoningTimelineId,
                    type: "reasoning",
                    content: "",
                  });
                }

                const reasoningIndex = timeline.findIndex(
                  (item) => item.id === currentReasoningTimelineId && item.type === "reasoning"
                );
                if (reasoningIndex !== -1) {
                  timeline[reasoningIndex] = {
                    ...timeline[reasoningIndex],
                    content: `${timeline[reasoningIndex].content || ""}${reasoning}`,
                  };
                }

                currentThinkingPhase += reasoning;
                if (!wasThinking) {
                  wasThinking = true;
                  if (accumulatedToolCalls.some((toolCall) => toolCall.batch === toolCallBatch)) {
                    toolCallBatch++;
                  }
                  thinkingPhases.push("");
                }
                thinkingPhases[thinkingPhases.length - 1] = currentThinkingPhase;

                pushChunk(
                  `data: ${JSON.stringify({
                    choices: [{
                      delta: { reasoning_content: reasoning },
                    }],
                  })}\n\n`
                );

                await updateDb();
              }

              if (delta?.tool_calls) {
                const eventTimestamp = Date.now();
                recordFirstToken(eventTimestamp);
                requestFirstTokenAt ??= eventTimestamp;
                for (const tc of delta.tool_calls) {
                  if (tc.index === undefined) {
                    continue;
                  }

                  if (tc.id && !toolCalls[tc.index]) {
                    toolCalls[tc.index] = {
                      id: tc.id,
                      type: "function",
                      function: { name: "", arguments: "" },
                    };
                  }
                  if (tc.function?.name && toolCalls[tc.index]) {
                    toolCalls[tc.index].function.name += tc.function.name;
                  }
                  if (tc.function?.arguments && toolCalls[tc.index]) {
                    toolCalls[tc.index].function.arguments += tc.function.arguments;
                  }
                }
              }

              const content = delta?.content;
              if (content) {
                const eventTimestamp = Date.now();
                recordFirstToken(eventTimestamp);
                requestFirstTokenAt ??= eventTimestamp;
                if (!currentContentTimelineId) {
                  currentContentTimelineId = nextTimelineId("content");
                  timeline.push({
                    id: currentContentTimelineId,
                    type: "content",
                    content: "",
                  });
                }

                const contentIndex = timeline.findIndex(
                  (item) => item.id === currentContentTimelineId && item.type === "content"
                );
                if (contentIndex !== -1) {
                  timeline[contentIndex] = {
                    ...timeline[contentIndex],
                    content: `${timeline[contentIndex].content || ""}${content}`,
                  };
                }

                assistantMessage += content;
                pushChunk(`data: ${data}\n\n`);
                await updateDb();
              }
            } catch {
              // Skip invalid JSON payloads.
            }
          },
        });
      } catch (error) {
        console.error("Streaming error:", error);
      }

      if (requestFirstTokenAt !== null) {
        totalStreamingDurationMs += Math.max(0, Date.now() - requestFirstTokenAt);
      }

      generationPromptTokens += requestPromptTokens;
      generationCompletionTokens += requestCompletionTokens;
      generationTotalTokens += requestTotalTokens;

      if (toolCalls.length > 0) {
        if (wasThinking) {
          wasThinking = false;
          currentThinkingPhase = "";
        }
        currentReasoningTimelineId = null;
        currentContentTimelineId = null;

        pushChunk(
          `data: ${JSON.stringify({
            type: "tool_call",
            tool_calls: toolCalls.map((toolCall) => ({
              id: toolCall.id,
              name: toolCall.function.name,
              arguments: toolCall.function.arguments,
            })),
          })}\n\n`
        );

        const toolCallsWithResults: Array<{
          id: string;
          name: string;
          arguments: string;
          result: string;
          batch: number;
        }> = [];
        const toolCallTimelineIds = new Map<string, string>();

        for (const toolCall of toolCalls) {
          const timelineId = nextTimelineId(`tool-${toolCall.id}`);
          toolCallTimelineIds.set(toolCall.id, timelineId);
          timeline.push({
            id: timelineId,
            type: "tool_call",
            toolCall: {
              id: toolCall.id,
              name: toolCall.function.name,
              arguments: toolCall.function.arguments,
              batch: toolCallBatch,
            },
          });
        }

        await updateDb(true);

        currentMessages.push({
          role: "assistant",
          content: assistantMessage || null,
          tool_calls: toolCalls,
        });

        const deliverToolResult = async (toolCall: ToolCall, result: string) => {
          const completedToolCall = {
            id: toolCall.id,
            name: toolCall.function.name,
            arguments: toolCall.function.arguments,
            result,
            batch: toolCallBatch,
          };
          toolCallsWithResults.push(completedToolCall);
          accumulatedToolCalls.push(completedToolCall);

          const timelineId = toolCallTimelineIds.get(toolCall.id);
          if (timelineId) {
            const timelineIndex = timeline.findIndex(
              (item) => item.id === timelineId && item.type === "tool_call" && item.toolCall
            );
            if (timelineIndex !== -1) {
              timeline[timelineIndex] = {
                ...timeline[timelineIndex],
                toolCall: {
                  ...timeline[timelineIndex].toolCall!,
                  result,
                },
              };
            }
          }

          pushChunk(
            `data: ${JSON.stringify({
              type: "tool_result",
              tool_call_id: toolCall.id,
              name: toolCall.function.name,
              result,
              status: "complete",
            })}\n\n`
          );

          if (chatId) {
            try {
              await prisma.message.create({
                data: {
                  chatId,
                  role: "tool",
                  content: result,
                  toolCallId: toolCall.id,
                },
              });
            } catch (dbError) {
              console.error("Failed to save tool response to DB:", dbError);
            }
          }

          currentMessages.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: result,
          });

          await updateDb(true);
        };

        let toolExecutionCancelled = false;
        for (const toolCall of toolCalls) {
          if (cancellationMonitor?.isCancelled()) {
            generationFailed = true;
            toolExecutionCancelled = true;
            break;
          }

          let result: string;
          try {
            const name = toolCall.function.name;
            if (name === "search") {
              result = await runToolWithCancellation(async (signal) => {
                const toolArgs = JSON.parse(toolCall.function.arguments);
                if (typeof toolArgs?.query !== "string") {
                  throw new Error("Missing or invalid \"query\"");
                }
                return executeSearchTool(toolArgs.query, signal);
              });
            } else if (name === RUN_CODE_TOOL.function.name) {
              result = await runToolWithCancellation(async (signal) => {
                const toolArgs = JSON.parse(toolCall.function.arguments);
                return executeRunCodeTool(toolArgs, signal);
              });
            } else {
              result = `Unknown tool "${name}". Advertised tools must be handled by the server; no result was executed.`;
            }
          } catch (err) {
            if (isAbortError(err) && cancellationMonitor?.isCancelled()) {
              generationFailed = true;
              toolExecutionCancelled = true;
              break;
            }
            console.error("Tool execution error:", toolCall.function.name, err);
            result = `Tool error (${toolCall.function.name}): ${(err as Error).message}`;
          }
          await deliverToolResult(toolCall, result);

          if (cancellationMonitor?.isCancelled()) {
            generationFailed = true;
            toolExecutionCancelled = true;
            break;
          }
        }

        continueLoop = !toolExecutionCancelled;
        if (toolExecutionCancelled) {
          break;
        }
      }
    }

    if (generationTotalTokens > 0 && userId) {
      const { logUsage } = await import("@/lib/user/usage");
      await logUsage(userId, model, {
        promptTokens: generationPromptTokens,
        completionTokens: generationCompletionTokens,
        totalTokens: generationTotalTokens,
      });
    }

    const finalNerdStats = buildNerdStats({ includeTps: true });

    if (assistantMessageId) {
      try {
        await persistStreamSnapshot({
          messageId: assistantMessageId,
          content: assistantMessage,
          thinkingPhases,
          nerdStats: finalNerdStats,
          toolCalls: accumulatedToolCalls,
          timeline,
          isComplete: true,
          clearTimeline: generationFailed,
        });

        if (chatId) {
          await prisma.chat.update({
            where: { id: chatId },
            data: { updatedAt: new Date() },
          });
        }
      } catch (dbError) {
        console.error("Failed to save final message to DB:", dbError);
      }
    }

    if (finalNerdStats) {
      pushChunk(
        `data: ${JSON.stringify({
          type: "nerd_stats",
          nerdStats: finalNerdStats,
        })}\n\n`
      );
    }

    if (titleGenerationPromise) {
      await titleGenerationPromise;
    }

    if (isClientConnected()) {
      try {
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      } catch {
        // Controller closed.
      }
    }
  } catch (error) {
    console.error("Generation error:", error);
  } finally {
    streamHeartbeat?.stop();
    cancellationMonitor?.stop();

    try {
      controller.close();
    } catch {
      // Controller already closed.
    }
  }
}
