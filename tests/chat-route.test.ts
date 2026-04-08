import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getCurrentDbUser,
  checkLimit,
  parseChatRequest,
  enforceChatRequestAccess,
  resolveModelRequest,
  prepareConversation,
  persistPendingAssistantMessage,
  runChatGeneration,
  createStreamAttachResponse,
  markStreamStarted,
  findFirst,
  getConfig,
  getFeatureFlags,
  isGuestModeEnabled,
} = vi.hoisted(() => ({
  getCurrentDbUser: vi.fn(),
  checkLimit: vi.fn(),
  parseChatRequest: vi.fn(),
  enforceChatRequestAccess: vi.fn(),
  resolveModelRequest: vi.fn(),
  prepareConversation: vi.fn(),
  persistPendingAssistantMessage: vi.fn(),
  runChatGeneration: vi.fn(),
  createStreamAttachResponse: vi.fn(),
  markStreamStarted: vi.fn(),
  findFirst: vi.fn(),
  getConfig: vi.fn(),
  getFeatureFlags: vi.fn(),
  isGuestModeEnabled: vi.fn(),
}));

class MockApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

vi.mock("@/lib/user/auth", () => ({
  getCurrentDbUser,
}));

vi.mock("@/lib/user/usage", () => ({
  checkLimit,
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    chat: {
      findFirst,
    },
  },
}));

vi.mock("@/lib/config", () => ({
  getConfig,
  getFeatureFlags,
  isGuestModeEnabled,
}));

vi.mock("@/lib/chat-request", () => ({
  parseChatRequest,
  enforceChatRequestAccess,
  resolveModelRequest,
  prepareConversation,
  persistPendingAssistantMessage,
}));

vi.mock("@/lib/chat-generation", () => ({
  runChatGeneration,
}));

vi.mock("@/lib/chat-stream", () => ({
  createStreamAttachResponse,
  markStreamStarted,
}));

vi.mock("@/lib/api", () => ({
  notFound: (message: string) => new MockApiError(message, 404),
  conflict: (message: string) => new MockApiError(message, 409),
  toApiErrorResponse: (error: unknown, fallbackMessage: string) => {
    if (error instanceof MockApiError) {
      return Response.json({ error: error.message }, { status: error.status });
    }

    return Response.json({ error: fallbackMessage }, { status: 500 });
  },
}));

import { POST } from "../app/api/chat/route";

function buildRequest(body: Record<string, unknown>) {
  return new Request("http://localhost/api/chat", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

describe("POST /api/chat", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    getCurrentDbUser.mockResolvedValue({ id: "user-1" });
    checkLimit.mockResolvedValue(true);
    getConfig.mockReturnValue({});
    getFeatureFlags.mockReturnValue({
      search: true,
      codeExecution: true,
      uploads: true,
    });
    isGuestModeEnabled.mockReturnValue(true);
    parseChatRequest.mockReturnValue({
      chatId: "chat-123",
      model: "model-1",
      thinkingEffort: "medium",
      searchEnabled: false,
      codeExecutionEnabled: false,
      resumeStream: true,
      regenerateMessageId: null,
      editTargetMessageId: null,
      attachmentIds: undefined,
      requestMessages: [],
      editedUserContent: "",
    });
    createStreamAttachResponse.mockResolvedValue(
      new Response("attached", { status: 200 })
    );
    resolveModelRequest.mockResolvedValue({
      config: {},
      supportsVision: false,
      selectedEndpoint: { url: "https://example.com" },
      headers: { Authorization: "Bearer test" },
      requestBody: { model: "model-1", stream: true },
    });
    prepareConversation.mockResolvedValue({
      assistantParentMessageId: "user-previous",
      isNewChat: false,
      normalizedChat: null,
      editedMessageRecord: null,
      newUserAttachmentIds: undefined,
      newUserContent: "Hello",
      messagesWithSystem: [
        { role: "system", content: "system" },
        { role: "user", content: "Hello" },
      ],
    });
    persistPendingAssistantMessage.mockResolvedValue("assistant-123");
    runChatGeneration.mockImplementation(async ({ controller, encoder }) => {
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    });
  });

  it("rejects resume requests for chats the user does not own", async () => {
    findFirst.mockResolvedValue(null);

    const response = await POST(buildRequest({ chatId: "chat-123", resumeStream: true }));

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Chat not found" });
    expect(createStreamAttachResponse).not.toHaveBeenCalled();
  });

  it("attaches to an active stream when the chat belongs to the user", async () => {
    findFirst.mockResolvedValue({ id: "chat-123" });

    const response = await POST(buildRequest({ chatId: "chat-123", resumeStream: true }));

    expect(response.status).toBe(200);
    expect(createStreamAttachResponse).toHaveBeenCalledWith("chat-123");
  });

  it("returns a conflict when no active stream is available to resume", async () => {
    findFirst.mockResolvedValue({ id: "chat-123" });
    createStreamAttachResponse.mockRejectedValue(
      new MockApiError("No active stream to resume", 409)
    );

    const response = await POST(buildRequest({ chatId: "chat-123", resumeStream: true }));

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "No active stream to resume" });
  });

  it("skips usage checks for resume requests", async () => {
    findFirst.mockResolvedValue({ id: "chat-123" });

    await POST(buildRequest({ chatId: "chat-123", resumeStream: true }));

    expect(checkLimit).not.toHaveBeenCalled();
  });

  it("returns 429 when an authenticated user has no remaining usage", async () => {
    parseChatRequest.mockReturnValue({
      chatId: "chat-123",
      model: "model-1",
      thinkingEffort: "medium",
      searchEnabled: false,
      codeExecutionEnabled: false,
      resumeStream: false,
      regenerateMessageId: null,
      editTargetMessageId: null,
      attachmentIds: undefined,
      requestMessages: [{ role: "user", content: "Hello" }],
      editedUserContent: "",
    });
    checkLimit.mockResolvedValue(false);

    const response = await POST(buildRequest({ chatId: "chat-123", model: "model-1" }));

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({
      error: "Weekly token limit reached. Please try again later.",
    });
    expect(resolveModelRequest).not.toHaveBeenCalled();
  });

  it("persists the pending assistant message and starts generation for normal requests", async () => {
    parseChatRequest.mockReturnValue({
      chatId: "chat-123",
      model: "model-1",
      thinkingEffort: "medium",
      searchEnabled: false,
      codeExecutionEnabled: false,
      resumeStream: false,
      regenerateMessageId: null,
      editTargetMessageId: null,
      attachmentIds: undefined,
      requestMessages: [{ role: "user", content: "Hello" }],
      editedUserContent: "",
    });

    const response = await POST(buildRequest({
      chatId: "chat-123",
      model: "model-1",
      messages: [{ role: "user", content: "Hello" }],
    }));

    expect(response.status).toBe(200);
    expect(markStreamStarted).toHaveBeenCalledWith("assistant-123", "model-1");

    const responseText = await response.text();
    expect(responseText).toContain("\"type\":\"message_id\"");
    expect(responseText).toContain("\"messageId\":\"assistant-123\"");
    expect(runChatGeneration).toHaveBeenCalledTimes(1);
    expect(runChatGeneration).toHaveBeenCalledWith(
      expect.objectContaining({
        chatId: "chat-123",
        assistantMessageId: "assistant-123",
        model: "model-1",
        messagesWithSystem: [
          { role: "system", content: "system" },
          { role: "user", content: "Hello" },
        ],
      })
    );
  });
});
