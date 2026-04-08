import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { badRequest, notFound, requireApiUser, toApiErrorResponse } from "@/lib/api";
import { requestStreamCancellation } from "@/lib/chat-stream";

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();

    const { chatId } = await req.json();

    if (!chatId) {
      throw badRequest("chatId is required");
    }

    const chat = await prisma.chat.findFirst({
      where: {
        id: chatId,
        userId: user.id,
      },
    });

    if (!chat) {
      throw notFound("Chat not found");
    }

    const cancelled = await requestStreamCancellation(chatId);

    if (cancelled) {
      return NextResponse.json({
        success: true,
        messageId: cancelled.messageId,
        content: cancelled.content,
      });
    }

    return NextResponse.json({ success: true, cancelled: false });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to cancel stream", "Cancel stream error:");
  }
}
