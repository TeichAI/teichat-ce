import type { Metadata } from "next";
import { getCurrentDbUser } from "@/lib/user/auth";
import { requireAuthenticatedPageSession } from "@/lib/auth-guard";
import { prisma } from "@/lib/db";
import {
  buildChatDescription,
  buildOpenGraphMetadata,
  buildTwitterMetadata,
} from "@/lib/metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const user = await getCurrentDbUser();
  const { id } = await params;

  const chat = user?.id
    ? await prisma.chat.findFirst({
        where: {
          id,
          userId: user.id,
        },
        select: {
          title: true,
        },
      })
    : null;

  const title = chat?.title?.trim() || "Chat";
  const description = buildChatDescription(chat?.title);

  return {
    title,
    description,
    openGraph: buildOpenGraphMetadata(title, description),
    twitter: buildTwitterMetadata(title, description),
  };
}

export default async function ChatConversationLayout({
  params,
  children,
}: {
  params: Promise<{ id: string }>;
  children: React.ReactNode;
}) {
  const { id } = await params;
  await requireAuthenticatedPageSession(`/chat/${id}`);

  return children;
}
