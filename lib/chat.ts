import { prisma } from "@/lib/db";
import type { ChatRecord, MessageRecord } from "@/lib/prisma-types";
import { getMimeType, getUploadKind } from "@/lib/upload";

export interface ChatAttachment {
  id: string;
  kind: "image" | "text";
  filename: string | null;
  mimeType: string | null;
  size: number | null;
}

export type HydratedChatMessage = MessageRecord & {
  attachments: ChatAttachment[];
};

export type BranchedChatMessage = HydratedChatMessage & {
  branchIndex: number;
  branchCount: number;
  siblingMessageIds: string[];
};

export type HydratedChat = ChatRecord & {
  messages: HydratedChatMessage[];
};

export type BranchedHydratedChat = ChatRecord & {
  activeLeafMessageId: string | null;
  messages: BranchedChatMessage[];
};

export type ChatWithMessages = ChatRecord & {
  messages: MessageRecord[];
};

function isVisibleMessage(message: MessageRecord): boolean {
  return message.role === "user" || message.role === "assistant";
}

export function getMessageUploadIds(images: unknown): string[] {
  if (!Array.isArray(images)) {
    return [];
  }

  return images.filter((value): value is string => typeof value === "string");
}

async function hydrateMessagesWithAttachments(
  messages: MessageRecord[],
  userId: string
): Promise<HydratedChatMessage[]> {
  const uploadIds = Array.from(
    new Set(messages.flatMap((message) => getMessageUploadIds(message.images)))
  );

  const uploads = uploadIds.length > 0
    ? await prisma.upload.findMany({
        where: {
          id: { in: uploadIds },
          userId,
        },
        select: {
          id: true,
          key: true,
          kind: true,
          filename: true,
          mimeType: true,
          size: true,
        },
      }) as Array<{
        id: string;
        key: string;
        kind: string | null;
        filename: string | null;
        mimeType: string | null;
        size: number | null;
      }>
    : [];

  const uploadsById = new Map(
    uploads.map((upload) => {
      const fallbackMimeType = getMimeType(upload.key.split(".").pop()?.toLowerCase() || "");

      return [
        upload.id,
        {
          id: upload.id,
          kind: (upload.kind || getUploadKind(upload.mimeType || fallbackMimeType)) as "image" | "text",
          filename: upload.filename,
          mimeType: upload.mimeType || fallbackMimeType,
          size: upload.size,
        },
      ] satisfies [string, ChatAttachment];
    })
  );

  return messages.map((message) => {
    const attachments = getMessageUploadIds(message.images).reduce<ChatAttachment[]>(
      (acc, uploadId) => {
        const attachment = uploadsById.get(uploadId);
        if (attachment) {
          acc.push(attachment);
        }
        return acc;
      },
      []
    );

    return {
      ...message,
      attachments,
    };
  });
}

export async function buildChatWithAttachments(
  chat: ChatRecord & { messages: MessageRecord[] }
): Promise<HydratedChat> {
  return {
    ...chat,
    messages: await hydrateMessagesWithAttachments(chat.messages, chat.userId),
  };
}

function shouldBackfillLineage(messages: MessageRecord[]): boolean {
  const visibleMessages = messages.filter(isVisibleMessage);
  if (visibleMessages.length <= 1) {
    return false;
  }

  const hasVisibleLineage = visibleMessages.slice(1).some((message) => message.parentMessageId !== null);
  const hasToolLineage = messages.some(
    (message) => message.role === "tool" && message.parentMessageId !== null
  );

  return !hasVisibleLineage && !hasToolLineage;
}

async function loadChatRecord(chatId: string): Promise<ChatWithMessages | null> {
  return prisma.chat.findUnique({
    where: { id: chatId },
    include: {
      messages: {
        orderBy: {
          createdAt: "asc",
        },
      },
    },
  });
}

export async function ensureChatLineage(chat: ChatWithMessages): Promise<ChatWithMessages> {
  const updates = [];
  let lastVisibleMessageId: string | null = null;
  let currentAssistantId: string | null = null;
  const visibleMessageIds = new Set<string>();

  const shouldBackfill = shouldBackfillLineage(chat.messages);

  for (const message of chat.messages) {
    if (!shouldBackfill) {
      if (isVisibleMessage(message)) {
        visibleMessageIds.add(message.id);
        lastVisibleMessageId = message.id;
        currentAssistantId = message.role === "assistant" ? message.id : null;
      }
      continue;
    }

    let expectedParentId: string | null = null;

    if (message.role === "tool") {
      expectedParentId = currentAssistantId;
    } else if (isVisibleMessage(message)) {
      visibleMessageIds.add(message.id);
      expectedParentId = lastVisibleMessageId;
      lastVisibleMessageId = message.id;
      currentAssistantId = message.role === "assistant" ? message.id : null;
    }

    if (message.parentMessageId !== expectedParentId) {
      updates.push(
        prisma.message.update({
          where: { id: message.id },
          data: {
            parentMessageId: expectedParentId,
          },
        })
      );
    }
  }

  const activeLeafMessageId = shouldBackfill
    ? lastVisibleMessageId
    : chat.activeLeafMessageId && visibleMessageIds.has(chat.activeLeafMessageId)
      ? chat.activeLeafMessageId
      : lastVisibleMessageId;

  if (chat.activeLeafMessageId !== activeLeafMessageId) {
    updates.push(
      prisma.chat.update({
        where: { id: chat.id },
        data: {
          activeLeafMessageId,
        },
      })
    );
  }

  if (updates.length === 0) {
    return chat;
  }

  await prisma.$transaction(updates);
  const updatedChat = await loadChatRecord(chat.id);
  if (!updatedChat) {
    throw new Error(`Chat ${chat.id} disappeared while updating lineage`);
  }

  return updatedChat;
}

function buildVisibleChildrenMap(messages: MessageRecord[]): Map<string | null, MessageRecord[]> {
  const childrenByParent = new Map<string | null, MessageRecord[]>();

  for (const message of messages) {
    if (!isVisibleMessage(message)) {
      continue;
    }

    const siblings = childrenByParent.get(message.parentMessageId) || [];
    siblings.push(message);
    childrenByParent.set(message.parentMessageId, siblings);
  }

  for (const siblings of childrenByParent.values()) {
    siblings.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  return childrenByParent;
}

export function resolveBranchLeafMessageId(
  messages: MessageRecord[],
  messageId: string | null | undefined
): string | null {
  if (!messageId) {
    return null;
  }

  const visibleMessages = messages.filter(isVisibleMessage);
  const visibleById = new Map(visibleMessages.map((message) => [message.id, message]));
  const childrenByParent = buildVisibleChildrenMap(messages);

  let currentMessage: MessageRecord | undefined = visibleById.get(messageId);
  if (!currentMessage) {
    return null;
  }

  while (currentMessage) {
    const children: MessageRecord[] = childrenByParent.get(currentMessage.id) || [];
    if (children.length === 0) {
      return currentMessage.id;
    }
    currentMessage = children[children.length - 1];
  }

  return null;
}

function resolveActivePath(messages: MessageRecord[], preferredMessageId?: string | null) {
  const visibleMessages = messages.filter(isVisibleMessage);
  const visibleById = new Map(visibleMessages.map((message) => [message.id, message]));

  const candidateLeafId =
    resolveBranchLeafMessageId(messages, preferredMessageId) ||
    visibleMessages[visibleMessages.length - 1]?.id ||
    null;

  if (!candidateLeafId) {
    return {
      activeLeafMessageId: null,
      pathMessages: [] as MessageRecord[],
      visibleMessages,
      visibleById,
      childrenByParent: buildVisibleChildrenMap(messages),
    };
  }

  const pathMessages: MessageRecord[] = [];
  let currentMessage = visibleById.get(candidateLeafId) || null;

  while (currentMessage) {
    pathMessages.push(currentMessage);
    currentMessage = currentMessage.parentMessageId
      ? visibleById.get(currentMessage.parentMessageId) || null
      : null;
  }

  pathMessages.reverse();

  return {
    activeLeafMessageId: candidateLeafId,
    pathMessages,
    visibleMessages,
    visibleById,
    childrenByParent: buildVisibleChildrenMap(messages),
  };
}

export function getActivePathMessages(
  messages: MessageRecord[],
  preferredMessageId?: string | null
): { activeLeafMessageId: string | null; messages: MessageRecord[] } {
  const { activeLeafMessageId, pathMessages } = resolveActivePath(messages, preferredMessageId);
  return {
    activeLeafMessageId,
    messages: pathMessages,
  };
}

export function getPathToMessage(
  messages: MessageRecord[],
  messageId?: string | null
): MessageRecord[] {
  if (!messageId) {
    return [];
  }

  const visibleMessages = messages.filter(isVisibleMessage);
  const visibleById = new Map(visibleMessages.map((message) => [message.id, message]));
  const pathMessages: MessageRecord[] = [];

  let currentMessage = visibleById.get(messageId) || null;
  while (currentMessage) {
    pathMessages.push(currentMessage);
    currentMessage = currentMessage.parentMessageId
      ? visibleById.get(currentMessage.parentMessageId) || null
      : null;
  }

  pathMessages.reverse();
  return pathMessages;
}

export async function buildBranchedChatWithAttachments(
  chat: ChatWithMessages,
  preferredMessageId?: string | null
): Promise<BranchedHydratedChat> {
  const normalizedChat = await ensureChatLineage(chat);
  const { activeLeafMessageId, pathMessages, childrenByParent } = resolveActivePath(
    normalizedChat.messages,
    preferredMessageId || normalizedChat.activeLeafMessageId
  );

  const hydratedMessages = await hydrateMessagesWithAttachments(pathMessages, normalizedChat.userId);

  return {
    ...normalizedChat,
    activeLeafMessageId,
    messages: hydratedMessages.map((message) => {
      const siblings = childrenByParent.get(message.parentMessageId) || [message];
      const siblingMessageIds = siblings.map((sibling) => sibling.id);
      const branchIndex = Math.max(0, siblingMessageIds.indexOf(message.id));

      return {
        ...message,
        branchIndex,
        branchCount: siblingMessageIds.length,
        siblingMessageIds,
      };
    }),
  };
}

export async function getOwnedBranchedChat(
  chatId: string,
  userId: string,
  preferredMessageId?: string | null
): Promise<BranchedHydratedChat | null> {
  const chat = await prisma.chat.findFirst({
    where: {
      id: chatId,
      userId,
    },
    include: {
      messages: {
        orderBy: {
          createdAt: "asc",
        },
      },
    },
  });

  if (!chat) {
    return null;
  }

  return buildBranchedChatWithAttachments(chat, preferredMessageId);
}

export async function getSharedChatSnapshot(chatId: string): Promise<ChatWithMessages | null> {
  const chat = await prisma.chat.findFirst({
    where: {
      id: chatId,
      sharedAt: {
        not: null,
      },
    },
  });

  if (!chat?.sharedAt) {
    return null;
  }

  const messages = await prisma.message.findMany({
    where: {
      chatId,
      createdAt: {
        lte: chat.sharedAt,
      },
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  return {
    ...chat,
    messages,
  };
}

export async function buildSharedChatWithAttachments(chatId: string): Promise<HydratedChat | null> {
  const chat = await getSharedChatSnapshot(chatId);

  if (!chat) {
    return null;
  }

  const normalizedChat = await ensureChatLineage(chat);
  const { pathMessages } = resolveActivePath(
    normalizedChat.messages,
    normalizedChat.activeLeafMessageId
  );

  return {
    ...normalizedChat,
    messages: await hydrateMessagesWithAttachments(pathMessages, normalizedChat.userId),
  };
}
