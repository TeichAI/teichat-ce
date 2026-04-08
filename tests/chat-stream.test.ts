import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  findFirst,
  findUnique,
  update,
} = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
}));

class MockApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

vi.mock("@/lib/db", () => ({
  prisma: {
    message: {
      findFirst,
      findUnique,
      update,
    },
  },
}));

vi.mock("@/lib/api", () => ({
  conflict: (message: string) => new MockApiError(message, 409),
}));

vi.mock("@/lib/chat-messages", () => ({
  normalizeMessageNerdStats: (value: unknown) => value,
}));

import {
  createCancellationMonitor,
  createStreamAttachResponse,
  persistStreamSnapshot,
  requestStreamCancellation,
  startStreamHeartbeat,
} from "../lib/chat-stream";

describe("chat-stream helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("throws a conflict when no active stream exists to attach to", async () => {
    findFirst.mockResolvedValue(null);

    await expect(createStreamAttachResponse("chat-1")).rejects.toMatchObject({
      message: "No active stream to resume",
      status: 409,
    });
  });

  it("persists thinking blocks, tool calls, and completion state", async () => {
    update.mockResolvedValue(undefined);

    await persistStreamSnapshot({
      messageId: "message-1",
      content: "Final answer",
      thinkingPhases: ["Plan", "Refine"],
      toolCalls: [
        {
          id: "tool-1",
          name: "search",
          arguments: "{\"query\":\"status\"}",
          result: "ok",
          batch: 0,
        },
      ],
      timeline: [
        { id: "reasoning-1", type: "reasoning", content: "Plan" },
      ],
      isComplete: true,
    });

    expect(update).toHaveBeenCalledWith({
      where: { id: "message-1" },
      data: expect.objectContaining({
        content: "<think>Plan</think>\n\n<think>Refine</think>\n\nFinal answer",
        toolCalls: [
          {
            id: "tool-1",
            name: "search",
            arguments: "{\"query\":\"status\"}",
            result: "ok",
            batch: 0,
          },
        ],
        timeline: [
          { id: "reasoning-1", type: "reasoning", content: "Plan" },
        ],
        isComplete: true,
        cancelRequested: false,
        streamHeartbeatAt: null,
      }),
    });
  });

  it("marks the latest incomplete assistant message as cancelled", async () => {
    findFirst.mockResolvedValue({
      id: "message-1",
      chatId: "chat-1",
      content: "<think>Plan</think>\n\nPartial answer",
      model: "model-1",
      toolCalls: [
        {
          id: "tool-1",
          name: "search",
          arguments: "{\"query\":\"status\"}",
          result: "ok",
        },
      ],
      timeline: null,
      isComplete: false,
      cancelRequested: false,
      streamHeartbeatAt: new Date("2026-04-02T10:00:00Z"),
    });
    update.mockResolvedValue(undefined);

    const snapshot = await requestStreamCancellation("chat-1");

    expect(update).toHaveBeenCalledWith({
      where: { id: "message-1" },
      data: expect.objectContaining({
        cancelRequested: true,
      }),
    });
    expect(snapshot).toMatchObject({
      chatId: "chat-1",
      messageId: "message-1",
      content: "Partial answer",
      thinking: ["Plan"],
      cancelRequested: true,
      toolCalls: [
        {
          id: "tool-1",
          name: "search",
          result: "ok",
        },
      ],
    });
  });

  it("refreshes heartbeat timestamps immediately and on an interval until stopped", async () => {
    vi.useFakeTimers();
    update.mockResolvedValue(undefined);

    const heartbeat = startStreamHeartbeat("message-1", 1_000);
    await Promise.resolve();

    expect(update).toHaveBeenCalled();
    const initialCalls = update.mock.calls.length;

    await vi.advanceTimersByTimeAsync(1_000);
    expect(update.mock.calls.length).toBeGreaterThan(initialCalls);

    heartbeat.stop();
    const stoppedCalls = update.mock.calls.length;
    await vi.advanceTimersByTimeAsync(2_000);
    expect(update.mock.calls.length).toBe(stoppedCalls);

    vi.useRealTimers();
  });

  it("polls for cancellation changes", async () => {
    vi.useFakeTimers();
    findUnique
      .mockResolvedValueOnce({ isComplete: false, cancelRequested: false })
      .mockResolvedValueOnce({ isComplete: false, cancelRequested: true });

    const monitor = createCancellationMonitor("message-1");
    await Promise.resolve();
    await Promise.resolve();
    expect(monitor.isCancelled()).toBe(false);

    await vi.advanceTimersByTimeAsync(250);
    await Promise.resolve();
    expect(monitor.isCancelled()).toBe(true);

    monitor.stop();
    vi.useRealTimers();
  });
});
