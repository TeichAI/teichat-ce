import { badRequest, notFound, unauthorized } from "@/lib/api";
import { ensureChatLineage, getMessageUploadIds, getPathToMessage } from "@/lib/chat";
import { buildUserMessagesWithAttachments, SEARCH_TOOL } from "@/lib/chat-completions";
import { getApiKey, type Config, type ResolvedFeatureFlags } from "@/lib/config";
import { prisma } from "@/lib/db";
import type { MessageRecord } from "@/lib/prisma-types";
import { RUN_CODE_TOOL } from "@/lib/code-tool";
import { getModelCatalogEntry } from "@/lib/model-catalog";
import { getSystemPrompt } from "@/lib/system-prompt";

type RawChatRequestBody = {
  messages?: unknown;
  model?: unknown;
  thinkingEffort?: unknown;
  searchEnabled?: unknown;
  codeExecutionEnabled?: unknown;
  resumeStream?: unknown;
  regenerateFromMessageId?: unknown;
  editMessageId?: unknown;
  editedContent?: unknown;
  attachments?: unknown;
  images?: unknown;
  chatId?: unknown;
};

export interface ChatRequestMessage {
  role: string;
  content: string;
}

export interface ParsedChatRequest {
  chatId: string | null;
  model: string;
  thinkingEffort: unknown;
  searchEnabled: boolean;
  codeExecutionEnabled: boolean;
  resumeStream: boolean;
  regenerateMessageId: string | null;
  editTargetMessageId: string | null;
  attachmentIds: string[] | undefined;
  requestMessages: ChatRequestMessage[];
  editedUserContent: string;
}

export interface ResolvedModelRequest {
  config: Config;
  supportsVision: boolean;
  selectedEndpoint: Config["endpoints"][number];
  headers: HeadersInit;
  requestBody: Record<string, unknown>;
}

export interface PreparedConversation {
  assistantParentMessageId: string | null;
  isNewChat: boolean;
  normalizedChat: Awaited<ReturnType<typeof ensureChatLineage>> | null;
  editedMessageRecord: MessageRecord | null;
  newUserAttachmentIds: string[] | undefined;
  newUserContent: string;
  messagesWithSystem: Array<Record<string, unknown>>;
}

function normalizeOptionalString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function normalizeMessages(value: unknown): ChatRequestMessage[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(
    (message): message is ChatRequestMessage =>
      !!message &&
      typeof message === "object" &&
      typeof (message as { role?: unknown }).role === "string" &&
      typeof (message as { content?: unknown }).content === "string"
  );
}

function normalizeAttachmentIds(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  return value.filter((item): item is string => typeof item === "string" && item.length > 0);
}

function normalizeAssistantMessageForApi(message: MessageRecord): Array<Record<string, unknown>> {
  const cleanContent = message.content.replace(/<think>[\s\S]*?<\/think>\s*\n*/g, "").trim();

  if (
    !message.toolCalls ||
    !Array.isArray(message.toolCalls) ||
    (message.toolCalls as Array<unknown>).length === 0
  ) {
    return cleanContent ? [{ role: "assistant", content: cleanContent }] : [];
  }

  const rawToolCalls = message.toolCalls as Array<Record<string, unknown>>;
  const apiToolCalls = rawToolCalls.map((toolCall) => {
    if (toolCall.function && typeof toolCall.function === "object") {
      return toolCall;
    }

    return {
      id: toolCall.id,
      type: "function" as const,
      function: {
        name: toolCall.name as string,
        arguments: toolCall.arguments as string,
      },
    };
  });

  const assistantMessages: Array<Record<string, unknown>> = [
    {
      role: "assistant",
      content: null,
      tool_calls: apiToolCalls,
    },
  ];

  for (const toolCall of rawToolCalls) {
    const result = toolCall.result as string | undefined;
    if (result) {
      assistantMessages.push({
        role: "tool",
        tool_call_id: toolCall.id as string,
        content: result,
      });
    }
  }

  if (cleanContent) {
    assistantMessages.push({
      role: "assistant",
      content: cleanContent,
    });
  }

  return assistantMessages;
}

export function parseChatRequest(body: RawChatRequestBody): ParsedChatRequest {
  if (body.chatId !== undefined && body.chatId !== null && typeof body.chatId !== "string") {
    throw badRequest("Invalid chatId");
  }

  const chatId = normalizeOptionalString(body.chatId);
  const model = normalizeOptionalString(body.model);
  const resumeStream = body.resumeStream === true;
  const regenerateMessageId = normalizeOptionalString(body.regenerateFromMessageId);
  const editTargetMessageId = normalizeOptionalString(body.editMessageId);
  const requestMessages = normalizeMessages(body.messages);
  const editedUserContent = typeof body.editedContent === "string" ? body.editedContent.trim() : "";
  const attachmentIds =
    normalizeAttachmentIds(body.attachments) ?? normalizeAttachmentIds(body.images);

  if (resumeStream && !chatId) {
    throw badRequest("chatId is required to resume a stream");
  }

  if (!resumeStream && ((!Array.isArray(body.messages) && !chatId) || !model)) {
    throw badRequest("Messages and model are required");
  }

  if (!resumeStream && !regenerateMessageId && !Array.isArray(body.messages)) {
    throw badRequest("Messages are required when sending a new prompt");
  }

  if (regenerateMessageId && editTargetMessageId) {
    throw badRequest("Choose either regeneration or editing, not both");
  }

  if ((regenerateMessageId || editTargetMessageId) && !chatId) {
    throw badRequest("chatId is required for regeneration or editing");
  }

  if (editTargetMessageId && !editedUserContent) {
    throw badRequest("Edited content is required");
  }

  return {
    chatId,
    model: model || "",
    thinkingEffort: body.thinkingEffort,
    searchEnabled: body.searchEnabled === true,
    codeExecutionEnabled: body.codeExecutionEnabled === true,
    resumeStream,
    regenerateMessageId,
    editTargetMessageId,
    attachmentIds,
    requestMessages,
    editedUserContent,
  };
}

export function enforceChatRequestAccess(
  parsed: ParsedChatRequest,
  isAuthenticated: boolean,
  features: ResolvedFeatureFlags,
  guestModeEnabled = true
) {
  const hasAttachments = Array.isArray(parsed.attachmentIds) && parsed.attachmentIds.length > 0;

  if (!features.uploads && hasAttachments) {
    throw badRequest("Uploads are disabled.");
  }

  if (isAuthenticated) {
    return;
  }

  if (!guestModeEnabled) {
    throw unauthorized("Guest access is disabled. Please sign in.");
  }

  if (parsed.chatId || parsed.resumeStream || parsed.regenerateMessageId || parsed.editTargetMessageId) {
    throw unauthorized("Login to access saved chats.");
  }

  if (features.search && parsed.searchEnabled) {
    throw unauthorized("Login to use search.");
  }

  if (features.codeExecution && parsed.codeExecutionEnabled) {
    throw unauthorized("Login to use code execution.");
  }

  if (features.uploads && hasAttachments) {
    throw unauthorized("Login to upload files.");
  }
}

export async function resolveModelRequest(
  parsed: ParsedChatRequest,
  isAuthenticated: boolean,
  config: Config
): Promise<ResolvedModelRequest> {
  const modelEntry = await getModelCatalogEntry(parsed.model);
  const supportsVision = modelEntry?.model.vision === true;

  if (!modelEntry) {
    throw notFound("Model not found in configuration");
  }

  if (!isAuthenticated && !modelEntry.model.noAuth) {
    throw unauthorized("Login to use this model.");
  }

  const selectedEndpoint = modelEntry.endpoint;

  const headers: HeadersInit = {
    "Content-Type": "application/json",
  };

  const apiKey = getApiKey(selectedEndpoint.key_env);
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
  }

  const requestBody: Record<string, unknown> = {
    model: parsed.model,
    stream: true,
  };

  if (modelEntry.model.thinking && parsed.thinkingEffort) {
    requestBody.thinking = {
      type: "enabled",
      budget_tokens:
        parsed.thinkingEffort === "low"
          ? 1024
          : parsed.thinkingEffort === "medium"
            ? 8192
            : 32768,
    };
  }

  const tools: Array<typeof SEARCH_TOOL | typeof RUN_CODE_TOOL> = [];
  if (parsed.searchEnabled) {
    tools.push(SEARCH_TOOL);
  }
  if (parsed.codeExecutionEnabled) {
    tools.push(RUN_CODE_TOOL);
  }
  if (tools.length > 0) {
    requestBody.tools = tools;
  }

  return {
    config,
    supportsVision,
    selectedEndpoint,
    headers,
    requestBody,
  };
}

export async function prepareConversation(
  parsed: ParsedChatRequest,
  userId: string | null,
  supportsVision: boolean
): Promise<PreparedConversation> {
  const conversationMessages: Array<Record<string, unknown>> = [];
  let assistantParentMessageId: string | null = null;
  let isNewChat = false;
  let normalizedChat: Awaited<ReturnType<typeof ensureChatLineage>> | null = null;
  let editedMessageRecord: MessageRecord | null = null;
  let newUserAttachmentIds = parsed.attachmentIds;
  const newUserContent = parsed.editTargetMessageId
    ? parsed.editedUserContent
    : parsed.requestMessages.length > 0
      ? parsed.requestMessages[parsed.requestMessages.length - 1].content
      : "";

  if (parsed.chatId) {
    const chatRecord = await prisma.chat.findFirst({
      where: {
        id: parsed.chatId,
        userId: userId!,
      },
      include: {
        messages: {
          orderBy: {
            createdAt: "asc",
          },
        },
      },
    }) as Awaited<ReturnType<typeof ensureChatLineage>> | null;

    if (!chatRecord) {
      throw notFound("Chat not found");
    }

    normalizedChat = await ensureChatLineage(chatRecord);

    if (parsed.editTargetMessageId) {
      const targetMessage = normalizedChat.messages.find(
        (message) => message.id === parsed.editTargetMessageId
      );

      if (!targetMessage || targetMessage.role !== "user") {
        throw notFound("User message not found for editing");
      }

      editedMessageRecord = targetMessage;
      newUserAttachmentIds = getMessageUploadIds(targetMessage.images);
      assistantParentMessageId = targetMessage.parentMessageId;
    } else if (parsed.regenerateMessageId) {
      const targetMessage = normalizedChat.messages.find(
        (message) => message.id === parsed.regenerateMessageId
      );

      if (!targetMessage || (targetMessage.role !== "assistant" && targetMessage.role !== "user")) {
        throw notFound("Message not found for regeneration");
      }

      assistantParentMessageId =
        targetMessage.role === "assistant" ? targetMessage.parentMessageId : targetMessage.id;

      if (!assistantParentMessageId) {
        throw badRequest("Cannot regenerate the root message");
      }
    } else {
      const activeLeafMessageId = normalizedChat.activeLeafMessageId;
      assistantParentMessageId = activeLeafMessageId;
      isNewChat =
        normalizedChat.messages.filter(
          (message) => message.role === "user" || message.role === "assistant"
        ).length === 0;

      const activeLeafMessage = normalizedChat.messages.find(
        (message) => message.id === activeLeafMessageId
      );

      if (activeLeafMessage?.role === "user") {
        throw badRequest("Regenerate the last user message before sending a new prompt.");
      }
    }

    const contextMessages = getPathToMessage(normalizedChat.messages, assistantParentMessageId);

    for (const message of contextMessages) {
      if (message.role === "user") {
        const builtMessages = await buildUserMessagesWithAttachments(
          message.content,
          message.images as string[] | null,
          userId!,
          supportsVision
        );
        conversationMessages.push(...builtMessages);
        continue;
      }

      if (message.role === "assistant") {
        conversationMessages.push(...normalizeAssistantMessageForApi(message));
      }
    }

    if (!parsed.regenerateMessageId) {
      const builtMessages = await buildUserMessagesWithAttachments(
        newUserContent,
        newUserAttachmentIds,
        userId!,
        supportsVision
      );
      conversationMessages.push(...builtMessages);
    }
  } else {
    for (let index = 0; index < parsed.requestMessages.length; index += 1) {
      const message = parsed.requestMessages[index];
      if (message.role === "user" && index === parsed.requestMessages.length - 1) {
        const builtMessages = await buildUserMessagesWithAttachments(
          message.content,
          parsed.attachmentIds,
          userId!,
          supportsVision
        );
        conversationMessages.push(...builtMessages);
      } else {
        conversationMessages.push({ role: message.role, content: message.content });
      }
    }
  }

  const messagesWithSystem = [
    {
      role: "system",
      content: getSystemPrompt({ codeExecutionEnabled: parsed.codeExecutionEnabled }),
    },
    ...conversationMessages,
  ];

  return {
    assistantParentMessageId,
    isNewChat,
    normalizedChat,
    editedMessageRecord,
    newUserAttachmentIds,
    newUserContent,
    messagesWithSystem,
  };
}

export async function persistPendingAssistantMessage(args: {
  chatId: string;
  model: string;
  regenerateMessageId: string | null;
  editTargetMessageId: string | null;
  assistantParentMessageId: string | null;
  normalizedChat: Awaited<ReturnType<typeof ensureChatLineage>> | null;
  editedMessageRecord: MessageRecord | null;
  newUserAttachmentIds: string[] | undefined;
  newUserContent: string;
}) {
  let assistantMessageId: string | null = null;
  let currentAssistantParentMessageId = args.assistantParentMessageId;

  await prisma.$transaction(async (tx) => {
    if (!args.regenerateMessageId) {
      const userMessage = await tx.message.create({
        data: {
          chatId: args.chatId,
          role: "user",
          content: args.newUserContent,
          images:
            args.newUserAttachmentIds && args.newUserAttachmentIds.length > 0
              ? args.newUserAttachmentIds
              : undefined,
          parentMessageId: args.editTargetMessageId
            ? args.editedMessageRecord?.parentMessageId || null
            : args.normalizedChat?.activeLeafMessageId || null,
        },
      });
      currentAssistantParentMessageId = userMessage.id;
    }

    const assistantMessage = await tx.message.create({
      data: {
        chatId: args.chatId,
        role: "assistant",
        content: "",
        model: args.model,
        parentMessageId: currentAssistantParentMessageId,
        isComplete: false,
        cancelRequested: false,
        streamHeartbeatAt: new Date(),
      },
    });

    assistantMessageId = assistantMessage.id;

    await tx.chat.update({
      where: { id: args.chatId },
      data: {
        activeLeafMessageId: assistantMessage.id,
        updatedAt: new Date(),
      },
    });
  });

  return assistantMessageId;
}
