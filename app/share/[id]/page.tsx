import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SharedChatViewer } from "@/components/chat/SharedChatViewer";
import { prisma } from "@/lib/db";
import { buildSharedChatWithAttachments } from "@/lib/chat";
import { toDisplayMessages } from "@/lib/chat-messages";
import { getModelCatalog } from "@/lib/model-catalog";
import {
  APP_NAME,
  buildOpenGraphMetadata,
  buildTwitterMetadata,
} from "@/lib/metadata";

export const dynamic = "force-dynamic";

async function getModelInfoById(modelIds: string[]) {
  const requestedModelIds = new Set(modelIds.filter(Boolean));
  const modelInfoById: Record<string, { displayName?: string; companyLogo?: string }> = {};

  if (requestedModelIds.size === 0) {
    return modelInfoById;
  }

  const { models } = await getModelCatalog();

  for (const entry of models) {
    if (!requestedModelIds.has(entry.model.id)) {
      continue;
    }

    modelInfoById[entry.model.id] = {
      displayName: entry.model.display_name || entry.model.id,
      companyLogo: entry.model.company_logo,
    };
  }

  return modelInfoById;
}

async function getSharedChat(chatId: string) {
  return buildSharedChatWithAttachments(chatId);
}

export async function generateMetadata(
  { params }: { params: Promise<{ id: string }> }
): Promise<Metadata> {
  const { id } = await params;
  const chat = await prisma.chat.findFirst({
    where: {
      id,
      sharedAt: {
        not: null,
      },
    },
    select: {
      title: true,
    },
  });

  const title = chat?.title?.trim() || "Shared Chat";
  const description = `View a shared read-only chat in ${APP_NAME}.`;

  return {
    title,
    description,
    openGraph: buildOpenGraphMetadata(title, description),
    twitter: buildTwitterMetadata(title, description),
  };
}

export default async function SharedChatPage(
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const chat = await getSharedChat(id);

  if (!chat) {
    notFound();
  }

  const messages = toDisplayMessages(chat.messages);
  const modelInfoById = await getModelInfoById(
    messages.map((message) => message.model).filter((model): model is string => Boolean(model))
  );

  return (
    <SharedChatViewer
      chatId={chat.id}
      title={chat.title}
      messages={messages}
      modelInfoById={modelInfoById}
    />
  );
}
