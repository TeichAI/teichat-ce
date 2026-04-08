import { describe, expect, it } from "vitest";
import { toDisplayMessages } from "../lib/chat-messages";

describe("toDisplayMessages", () => {
  it("keeps a matching assistant timeline", () => {
    const messages = toDisplayMessages([
      {
        id: "assistant-1",
        role: "assistant",
        content: "<think>Plan</think>\n\nHello world",
        toolCalls: [
          {
            id: "tool-1",
            name: "search",
            arguments: "{\"query\":\"hello\"}",
            result: "done",
          },
        ],
        timeline: [
          {
            id: "reasoning-1",
            type: "reasoning",
            content: "Plan",
          },
          {
            id: "tool-1",
            type: "tool_call",
            toolCall: {
              id: "tool-1",
              name: "search",
              arguments: "{\"query\":\"hello\"}",
              result: "done",
            },
          },
          {
            id: "content-1",
            type: "content",
            content: "Hello world",
          },
        ],
      },
    ]);

    expect(messages).toHaveLength(1);
    expect(messages[0].timeline).toHaveLength(3);
    expect(messages[0].toolCalls?.[0]).toMatchObject({
      id: "tool-1",
      name: "search",
      result: "done",
    });
  });

  it("normalizes legacy tool call records", () => {
    const messages = toDisplayMessages([
      {
        id: "assistant-legacy",
        role: "assistant",
        content: "Hello from before the refactor",
        toolCalls: [
          {
            id: "tool-legacy",
            type: "function",
            function: {
              name: "search",
              arguments: "{\"query\":\"legacy\"}",
            },
          },
        ],
      },
    ]);

    expect(messages[0].toolCalls).toEqual([
      {
        id: "tool-legacy",
        name: "search",
        arguments: "{\"query\":\"legacy\"}",
        isSearching: false,
      },
    ]);
  });

  it("drops malformed tool call entries instead of throwing", () => {
    const messages = toDisplayMessages([
      {
        id: "assistant-bad",
        role: "assistant",
        content: "Malformed history",
        toolCalls: [
          null,
          "bad-entry",
          {
            id: "tool-good",
            name: "run_code",
            arguments: "{\"language\":\"python\"}",
            result: "ok",
            batch: 1,
          },
        ],
      },
    ]);

    expect(messages[0].toolCalls).toEqual([
      {
        id: "tool-good",
        name: "run_code",
        arguments: "{\"language\":\"python\"}",
        result: "ok",
        isSearching: false,
        batch: 1,
      },
    ]);
  });

  it("returns undefined tool calls when every stored entry is malformed", () => {
    const messages = toDisplayMessages([
      {
        id: "assistant-empty",
        role: "assistant",
        content: "Only malformed tool calls",
        toolCalls: [null, "broken"],
      },
    ]);

    expect(messages[0].toolCalls).toBeUndefined();
  });

  it("drops a stale timeline that no longer matches the stored content", () => {
    const messages = toDisplayMessages([
      {
        id: "assistant-2",
        role: "assistant",
        content: "<think>Plan</think>\n\nUpdated reply",
        timeline: [
          {
            id: "content-1",
            type: "content",
            content: "Older reply",
          },
        ],
      },
    ]);

    expect(messages).toHaveLength(1);
    expect(messages[0].timeline).toBeUndefined();
  });

  it("drops a timeline when tool results no longer match", () => {
    const messages = toDisplayMessages([
      {
        id: "assistant-3",
        role: "assistant",
        content: "Search complete",
        toolCalls: [
          {
            id: "tool-1",
            name: "search",
            arguments: "{\"query\":\"weather\"}",
            result: "sunny",
          },
        ],
        timeline: [
          {
            id: "tool-1",
            type: "tool_call",
            toolCall: {
              id: "tool-1",
              name: "search",
              arguments: "{\"query\":\"weather\"}",
              result: "rainy",
            },
          },
          {
            id: "content-1",
            type: "content",
            content: "Search complete",
          },
        ],
      },
    ]);

    expect(messages[0].timeline).toBeUndefined();
  });
});
