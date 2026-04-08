import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  executeRunCodeTool,
  executeSearchTool,
  generateChatTitle,
  consumeSseDataEvents,
  createCancellationMonitor,
  persistStreamSnapshot,
  startStreamHeartbeat,
  createMessage,
  updateChat,
} = vi.hoisted(() => ({
  executeRunCodeTool: vi.fn(),
  executeSearchTool: vi.fn(),
  generateChatTitle: vi.fn(),
  consumeSseDataEvents: vi.fn(),
  createCancellationMonitor: vi.fn(),
  persistStreamSnapshot: vi.fn(),
  startStreamHeartbeat: vi.fn(),
  createMessage: vi.fn(),
  updateChat: vi.fn(),
}));

vi.mock("@/lib/code-tool", () => ({
  RUN_CODE_TOOL: {
    function: {
      name: "run_code",
    },
  },
  executeRunCodeTool,
}));

vi.mock("@/lib/chat-completions", () => ({
  executeSearchTool,
  generateChatTitle,
}));

vi.mock("@/lib/sse", () => ({
  consumeSseDataEvents,
}));

vi.mock("@/lib/chat-stream", () => ({
  createCancellationMonitor,
  persistStreamSnapshot,
  startStreamHeartbeat,
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    message: {
      create: createMessage,
    },
    chat: {
      update: updateChat,
    },
  },
}));

import { runChatGeneration } from "../lib/chat-generation";

function createSseResponse(events: string[]) {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const event of events) {
          controller.enqueue(encoder.encode(`data: ${event}\n\n`));
        }
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      },
    }),
    { status: 200 }
  );
}

describe("runChatGeneration", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);

    generateChatTitle.mockResolvedValue(null);
    consumeSseDataEvents.mockImplementation(async ({
      reader,
      decoder = new TextDecoder(),
      onData,
      shouldContinue,
    }) => {
      let buffer = "";

      while (true) {
        if (shouldContinue && !shouldContinue()) {
          break;
        }

        const { done, value } = await reader.read();
        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true }).replace(/\r/g, "");

        while (true) {
          const boundary = buffer.indexOf("\n\n");
          if (boundary === -1) {
            break;
          }

          const rawEvent = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);

          const dataLines = rawEvent
            .split("\n")
            .filter((line) => line.startsWith("data:"))
            .map((line) => (line.startsWith("data: ") ? line.slice(6) : line.slice(5)));

          const data = dataLines.join("\n");
          if (!data || data === "[DONE]") {
            continue;
          }

          await onData(data);
        }
      }
    });
    createMessage.mockResolvedValue(undefined);
    updateChat.mockResolvedValue(undefined);
    persistStreamSnapshot.mockResolvedValue(undefined);
    startStreamHeartbeat.mockReturnValue({ stop: vi.fn() });
    createCancellationMonitor.mockReturnValue({
      isCancelled: () => false,
      stop: vi.fn(),
    });
  });

  it("starts and stops a heartbeat while streaming tool results", async () => {
    fetchMock
      .mockResolvedValueOnce(
        createSseResponse([
          JSON.stringify({
            choices: [{
              delta: {
                tool_calls: [
                  {
                    index: 0,
                    id: "tool-1",
                    function: {
                      name: "search",
                      arguments: "{\"query\":\"status\"}",
                    },
                  },
                ],
              },
            }],
          }),
        ])
      )
      .mockResolvedValueOnce(
        createSseResponse([
          JSON.stringify({
            choices: [{
              delta: {
                content: "Final answer",
              },
            }],
          }),
        ])
      );
    executeSearchTool.mockResolvedValue("Search result");

    const decoder = new TextDecoder();
    const chunks: string[] = [];
    const controller = {
      enqueue(value: Uint8Array) {
        chunks.push(decoder.decode(value, { stream: true }));
      },
      close: vi.fn(),
    } as unknown as ReadableStreamDefaultController;

    await runChatGeneration({
      controller,
      isClientConnected: () => true,
      messagesWithSystem: [{ role: "system", content: "system" }],
      requestBody: { model: "model-1", stream: true },
      selectedEndpoint: { url: "https://example.com" },
      headers: {},
      chatId: "chat-1",
      assistantMessageId: "assistant-1",
      model: "model-1",
      encoder: new TextEncoder(),
      decoder: new TextDecoder(),
      userId: null,
    });

    expect(startStreamHeartbeat).toHaveBeenCalledWith("assistant-1");
    expect(startStreamHeartbeat.mock.results[0]?.value.stop).toHaveBeenCalled();
    expect(executeSearchTool).toHaveBeenCalledWith("status", expect.any(AbortSignal));
    expect(createMessage).toHaveBeenCalledWith({
      data: {
        chatId: "chat-1",
        role: "tool",
        content: "Search result",
        toolCallId: "tool-1",
      },
    });
    expect(chunks.join("")).toContain("\"type\":\"tool_result\"");

    expect(persistStreamSnapshot).toHaveBeenCalledWith(expect.objectContaining({
      messageId: "assistant-1",
      toolCalls: [
        expect.objectContaining({
          id: "tool-1",
          name: "search",
          result: "Search result",
        }),
      ],
    }));
    expect(persistStreamSnapshot).toHaveBeenCalledWith(expect.objectContaining({
      messageId: "assistant-1",
      isComplete: true,
    }));
  });

  it("aborts tool execution when cancellation is requested mid-run", async () => {
    vi.useFakeTimers();

    let cancelled = false;
    createCancellationMonitor.mockReturnValue({
      isCancelled: () => cancelled,
      stop: vi.fn(),
    });
    fetchMock.mockResolvedValue(
      createSseResponse([
        JSON.stringify({
          choices: [{
            delta: {
              tool_calls: [
                {
                  index: 0,
                  id: "tool-1",
                  function: {
                    name: "search",
                    arguments: "{\"query\":\"status\"}",
                  },
                },
              ],
            },
          }],
        }),
      ])
    );
    let receivedSignal: AbortSignal | undefined;
    let resolveToolStarted: (() => void) | null = null;
    const toolStarted = new Promise<void>((resolve) => {
      resolveToolStarted = resolve;
    });
    executeSearchTool.mockImplementation((_: string, signal?: AbortSignal) =>
      new Promise<string>((resolve, reject) => {
        receivedSignal = signal;
        resolveToolStarted?.();
        signal?.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        }, { once: true });

        setTimeout(() => resolve("late result"), 5_000);
      })
    );

    const decoder = new TextDecoder();
    const chunks: string[] = [];
    const controller = {
      enqueue(value: Uint8Array) {
        chunks.push(decoder.decode(value, { stream: true }));
      },
      close: vi.fn(),
    } as unknown as ReadableStreamDefaultController;

    const generationPromise = runChatGeneration({
      controller,
      isClientConnected: () => true,
      messagesWithSystem: [{ role: "system", content: "system" }],
      requestBody: { model: "model-1", stream: true },
      selectedEndpoint: { url: "https://example.com" },
      headers: {},
      chatId: "chat-1",
      assistantMessageId: "assistant-1",
      model: "model-1",
      encoder: new TextEncoder(),
      decoder: new TextDecoder(),
      userId: null,
    });

    await toolStarted;
    cancelled = true;
    await vi.advanceTimersByTimeAsync(200);
    await generationPromise;

    expect(chunks.join("")).not.toContain("\"type\":\"tool_result\"");
    expect(receivedSignal?.aborted).toBe(true);
    expect(createMessage).not.toHaveBeenCalled();
    expect(persistStreamSnapshot.mock.calls.at(-1)?.[0]).toMatchObject({
      messageId: "assistant-1",
      isComplete: true,
    });

    vi.useRealTimers();
  });

  it("emits a title update when background title generation succeeds", async () => {
    fetchMock.mockResolvedValue(createSseResponse([]));
    generateChatTitle.mockResolvedValue("Fresh title");

    const decoder = new TextDecoder();
    const chunks: string[] = [];
    const controller = {
      enqueue(value: Uint8Array) {
        chunks.push(decoder.decode(value, { stream: true }));
      },
      close: vi.fn(),
    } as unknown as ReadableStreamDefaultController;

    await runChatGeneration({
      controller,
      isClientConnected: () => true,
      messagesWithSystem: [{ role: "system", content: "system" }],
      requestBody: { model: "model-1", stream: true },
      selectedEndpoint: { url: "https://example.com" },
      headers: {},
      chatId: "chat-1",
      assistantMessageId: "assistant-1",
      model: "model-1",
      encoder: new TextEncoder(),
      decoder: new TextDecoder(),
      userId: null,
      titleGeneration: {
        isNewChat: true,
        userMessage: "Hello",
        config: {} as never,
      },
    });

    expect(chunks.join("")).toContain("\"type\":\"title_update\"");
    expect(chunks.join("")).toContain("\"title\":\"Fresh title\"");
  });
});
