import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser, toApiErrorResponse } from "@/lib/api";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
};

// Get all chats for the current user with pagination support
export async function GET(req: Request) {
  try {
    const user = await requireApiUser();

    // Parse query parameters for pagination
    const { searchParams } = new URL(req.url);
    const cursor = searchParams.get("cursor"); // ISO timestamp string
    const limit = parseInt(searchParams.get("limit") || "20", 10);

    // Build the where clause
    const where: any = {
      userId: user.id,
    };

    // If cursor is provided, only fetch chats older than the cursor
    if (cursor) {
      where.updatedAt = {
        lt: new Date(cursor),
      };
    }

    const chats = await prisma.chat.findMany({
      where,
      orderBy: {
        updatedAt: "desc",
      },
      take: limit + 1, // Fetch one extra to determine if there are more
      include: {
        messages: {
          take: 1,
          orderBy: {
            createdAt: "asc",
          },
        },
      },
    });

    // Check if there are more chats
    const hasMore = chats.length > limit;
    const returnChats = hasMore ? chats.slice(0, limit) : chats;

    // Get the cursor for the next page (updatedAt of the last chat)
    const nextCursor = hasMore && returnChats.length > 0
      ? returnChats[returnChats.length - 1].updatedAt.toISOString()
      : null;

    return NextResponse.json(
      {
        chats: returnChats,
        nextCursor,
        hasMore,
      },
      {
        headers: NO_STORE_HEADERS,
      }
    );
  } catch (error) {
    return toApiErrorResponse(error, "Failed to fetch chats", "Chats API error:");
  }
}

// Create a new chat
export async function POST(req: Request) {
  try {
    const user = await requireApiUser();

    const { title } = await req.json();

    const chat = await prisma.chat.create({
      data: {
        userId: user.id,
        title: title || "New Chat",
      },
    });

    return NextResponse.json({ chat }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to create chat", "Create chat error:");
  }
}
