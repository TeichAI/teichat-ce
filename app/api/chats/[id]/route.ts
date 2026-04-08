import { NextResponse } from "next/server";
import { getCurrentDbUser } from "@/lib/user/auth";
import { prisma } from "@/lib/db";
import {
  getOwnedBranchedChat,
  resolveBranchLeafMessageId,
} from "@/lib/chat";
import type { MessageRecord } from "@/lib/prisma-types";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
};

// Get a specific chat with messages
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentDbUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const activeMessageId = searchParams.get("messageId");

    const chat = await getOwnedBranchedChat(id, user.id, activeMessageId);

    if (!chat) {
      return NextResponse.json({ error: "Chat not found" }, { status: 404 });
    }

    return NextResponse.json(
      { chat },
      {
        headers: NO_STORE_HEADERS,
      }
    );
  } catch (error) {
    console.error("Get chat error:", error);
    return NextResponse.json(
      { error: "Failed to fetch chat" },
      { status: 500 }
    );
  }
}

// Create a message in the chat (used for saving partial assistant responses)
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentDbUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const { content, model, role = "assistant" } = await req.json();

    if (!content || typeof content !== "string") {
      return NextResponse.json(
        { error: "Content is required" },
        { status: 400 }
      );
    }

    const chat = await prisma.chat.findFirst({
      where: {
        id,
        userId: user.id,
      },
    });

    if (!chat) {
      return NextResponse.json({ error: "Chat not found" }, { status: 404 });
    }

    const message = await prisma.message.create({
      data: {
        chatId: id,
        role: role === "user" ? "user" : "assistant",
        content,
        model,
        parentMessageId: chat.activeLeafMessageId,
      },
    });

    await prisma.chat.update({
      where: { id },
      data: {
        activeLeafMessageId: message.id,
        updatedAt: new Date(),
      },
    });

    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    console.error("Create message error:", error);
    return NextResponse.json(
      { error: "Failed to save message" },
      { status: 500 }
    );
  }
}

// Delete a chat
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentDbUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const chat = await prisma.chat.findFirst({
      where: {
        id: id,
        userId: user.id,
      },
    });

    if (!chat) {
      return NextResponse.json({ error: "Chat not found" }, { status: 404 });
    }

    await prisma.chat.delete({
      where: {
        id: id,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete chat error:", error);
    return NextResponse.json(
      { error: "Failed to delete chat" },
      { status: 500 }
    );
  }
}

// Update chat title
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentDbUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const activeMessageId =
      typeof body?.activeMessageId === "string" && body.activeMessageId.trim()
        ? body.activeMessageId.trim()
        : null;
    const { id } = await params;

    if (!title && !activeMessageId) {
      return NextResponse.json(
        { error: "Nothing to update" },
        { status: 400 }
      );
    }

    const chat = await prisma.chat.findFirst({
      where: {
        id: id,
        userId: user.id,
      },
      include: {
        messages: {
          orderBy: {
            createdAt: "asc",
          },
        },
      },
    }) as { messages: MessageRecord[] } | null;

    if (!chat) {
      return NextResponse.json({ error: "Chat not found" }, { status: 404 });
    }

    const data: {
      title?: string;
      activeLeafMessageId?: string | null;
    } = {};

    if (title) {
      data.title = title;
    }

    if (activeMessageId) {
      const targetMessage = chat.messages.find(
        (message) =>
          message.id === activeMessageId &&
          (message.role === "user" || message.role === "assistant")
      );

      if (!targetMessage) {
        return NextResponse.json(
          { error: "Message not found in chat" },
          { status: 404 }
        );
      }

      data.activeLeafMessageId = resolveBranchLeafMessageId(chat.messages, activeMessageId);
    }

    await prisma.chat.update({
      where: {
        id: id,
      },
      data,
    });

    const updatedChat = await getOwnedBranchedChat(id, user.id);
    if (!updatedChat) {
      return NextResponse.json({ error: "Chat not found" }, { status: 404 });
    }

    return NextResponse.json({ chat: updatedChat });
  } catch (error) {
    console.error("Update chat error:", error);
    return NextResponse.json(
      { error: "Failed to update chat" },
      { status: 500 }
    );
  }
}
