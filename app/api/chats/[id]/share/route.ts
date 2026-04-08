import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { notFound, requireApiUser, toApiErrorResponse } from "@/lib/api";

async function getOwnedChat(chatId: string, userId: string) {
  return prisma.chat.findFirst({
    where: {
      id: chatId,
      userId,
    },
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();

    const { id } = await params;
    const chat = await getOwnedChat(id, user.id);

    if (!chat) {
      throw notFound("Chat not found");
    }

    const updatedChat = await prisma.chat.update({
      where: { id },
      data: {
        sharedAt: chat.sharedAt || new Date(),
      },
    });

    return NextResponse.json({ chat: updatedChat });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to share chat", "Share chat error:");
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();

    const { id } = await params;
    const chat = await getOwnedChat(id, user.id);

    if (!chat) {
      throw notFound("Chat not found");
    }

    const updatedChat = await prisma.chat.update({
      where: { id },
      data: {
        sharedAt: null,
      },
    });

    return NextResponse.json({ chat: updatedChat });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to unshare chat", "Unshare chat error:");
  }
}
