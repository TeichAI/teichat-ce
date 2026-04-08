import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ensureChatLineage, type ChatWithMessages } from "@/lib/chat";
import { badRequest, notFound, requireApiUser, toApiErrorResponse } from "@/lib/api";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const messageId =
      typeof body?.messageId === "string" && body.messageId.trim()
        ? body.messageId.trim()
        : null;

    if (!messageId) {
      throw badRequest("messageId is required");
    }

    const sourceChat = await prisma.chat.findFirst({
      where: {
        id,
        userId: user.id,
      },
      include: {
        messages: {
          orderBy: {
            createdAt: "asc",
          },
        },
      },
    }) as ChatWithMessages | null;

    if (!sourceChat) {
      throw notFound("Chat not found");
    }

    const normalizedChat = await ensureChatLineage(sourceChat);
    const visibleMessages = normalizedChat.messages.filter(
      (message) => message.role === "user" || message.role === "assistant"
    );
    const visibleById = new Map(visibleMessages.map((message) => [message.id, message]));
    const targetMessage = visibleById.get(messageId);

    if (!targetMessage) {
      throw notFound("Message not found in chat");
    }

    const path: typeof visibleMessages = [];
    let cursor: (typeof visibleMessages)[number] | null = targetMessage;
    while (cursor) {
      path.push(cursor);
      cursor = cursor.parentMessageId
        ? visibleById.get(cursor.parentMessageId) || null
        : null;
    }
    path.reverse();

    const toolChildrenByParent = new Map<string, typeof normalizedChat.messages>();
    for (const message of normalizedChat.messages) {
      if (message.role !== "tool" || !message.parentMessageId) {
        continue;
      }

      const toolMessages = toolChildrenByParent.get(message.parentMessageId) || [];
      toolMessages.push(message);
      toolChildrenByParent.set(message.parentMessageId, toolMessages);
    }

    const forkTitle = sourceChat.title === "New Chat"
      ? "New Chat"
      : `${sourceChat.title} (Fork)`;

    const forkedChat = await prisma.$transaction(async (tx) => {
      const chat = await tx.chat.create({
        data: {
          userId: user.id,
          title: forkTitle,
          forkedFromChatId: sourceChat.id,
          forkedFromMessageId: targetMessage.id,
        },
      }) as { id: string };

      const messageIdMap = new Map<string, string>();
      let activeLeafMessageId: string | null = null;

      for (const message of path) {
        const clonedMessage = await tx.message.create({
          data: {
            chatId: chat.id,
            role: message.role,
            content: message.content,
            model: message.model,
            images: message.images ?? undefined,
            nerdStats: message.nerdStats ?? undefined,
            toolCalls: message.toolCalls ?? undefined,
            timeline: message.timeline ?? undefined,
            toolCallId: message.toolCallId,
            parentMessageId: message.parentMessageId
              ? messageIdMap.get(message.parentMessageId) || null
              : null,
            isComplete: message.isComplete,
          },
        });

        messageIdMap.set(message.id, clonedMessage.id);
        activeLeafMessageId = clonedMessage.id;

        const toolMessages = toolChildrenByParent.get(message.id) || [];
        for (const toolMessage of toolMessages) {
          await tx.message.create({
            data: {
              chatId: chat.id,
              role: "tool",
              content: toolMessage.content,
              toolCallId: toolMessage.toolCallId,
              parentMessageId: clonedMessage.id,
              isComplete: toolMessage.isComplete,
            },
          });
        }
      }

      return tx.chat.update({
        where: { id: chat.id },
        data: {
          activeLeafMessageId,
        },
      });
    });

    return NextResponse.json({ chat: forkedChat }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to fork chat", "Fork chat error:");
  }
}
