import { NextResponse } from "next/server";
import { getCurrentDbUser } from "@/lib/user/auth";
import { checkLimit } from "@/lib/user/usage";
import { prisma } from "@/lib/db";
import { getConfig, getFeatureFlags, isGuestModeEnabled } from "@/lib/config";
import {
  enforceChatRequestAccess,
  parseChatRequest,
  persistPendingAssistantMessage,
  prepareConversation,
  resolveModelRequest,
} from "@/lib/chat-request";
import { runChatGeneration } from "@/lib/chat-generation";
import { createStreamAttachResponse, markStreamStarted } from "@/lib/chat-stream";
import { notFound, toApiErrorResponse } from "@/lib/api";

export async function POST(req: Request) {
  try {
    const user = await getCurrentDbUser();
    const userId = user?.id ?? null;
    const isAuthenticated = !!userId;
    const config = await getConfig();
    const features = getFeatureFlags(config);

    const parsed = parseChatRequest(await req.json());
    if (!features.search) {
      parsed.searchEnabled = false;
    }
    if (!features.codeExecution) {
      parsed.codeExecutionEnabled = false;
    }
    enforceChatRequestAccess(parsed, isAuthenticated, features, isGuestModeEnabled(config));

    if (parsed.resumeStream && parsed.chatId) {
      const ownedChat = await prisma.chat.findFirst({
        where: {
          id: parsed.chatId,
          userId: userId!,
        },
        select: { id: true },
      });

      if (!ownedChat) {
        throw notFound("Chat not found");
      }

      return await createStreamAttachResponse(parsed.chatId);
    }

    if (userId) {
      const hasRemaining = await checkLimit(userId);
      if (!hasRemaining) {
        return NextResponse.json(
          { error: "Weekly token limit reached. Please try again later." },
          { status: 429 }
        );
      }
    }

    const { supportsVision, selectedEndpoint, headers, requestBody } =
      await resolveModelRequest(parsed, isAuthenticated, config);
    const {
      assistantParentMessageId,
      isNewChat,
      normalizedChat,
      editedMessageRecord,
      newUserAttachmentIds,
      newUserContent,
      messagesWithSystem,
    } = await prepareConversation(parsed, userId, supportsVision);

    requestBody.messages = messagesWithSystem;

    let assistantMessageId: string | null = null;

    if (parsed.chatId) {
      assistantMessageId = await persistPendingAssistantMessage({
        chatId: parsed.chatId,
        model: parsed.model,
        regenerateMessageId: parsed.regenerateMessageId,
        editTargetMessageId: parsed.editTargetMessageId,
        assistantParentMessageId,
        normalizedChat,
        editedMessageRecord,
        newUserAttachmentIds,
        newUserContent,
      });
    }

    if (assistantMessageId) {
      await markStreamStarted(assistantMessageId, parsed.model);
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    let clientConnected = true;

    const stream = new ReadableStream({
      async start(controller) {
        if (assistantMessageId) {
          const messageIdChunk = `data: ${JSON.stringify({
            type: "message_id",
            messageId: assistantMessageId,
          })}\n\n`;
          try {
            controller.enqueue(encoder.encode(messageIdChunk));
          } catch {}
        }

        void runChatGeneration({
          controller,
          isClientConnected: () => clientConnected,
          messagesWithSystem,
          requestBody,
          selectedEndpoint,
          headers,
          chatId: parsed.chatId,
          assistantMessageId,
          model: parsed.model,
          encoder,
          decoder,
          userId,
          titleGeneration:
            isNewChat && parsed.chatId
              ? {
                  isNewChat: true,
                  userMessage: newUserContent,
                  config,
                }
              : undefined,
        });
      },
      cancel() {
        clientConnected = false;
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    return toApiErrorResponse(error, "Internal server error", "Chat API error:");
  }
}
