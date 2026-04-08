import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getConfig, getFeatureFlags } from "@/lib/config";
import { getMimeType, getUploadKind } from "@/lib/upload";
import { deleteUploadsForWhere } from "@/lib/upload-deletion";
import { badRequest, requireApiUser, toApiErrorResponse } from "@/lib/api";

const PAGE_SIZE = 20;
const MESSAGE_UPDATE_BATCH_SIZE = 50;
const MESSAGE_ATTACHMENT_FILTER_BATCH_SIZE = 25;

function chunkArray<T>(items: T[], size: number) {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

function buildMessageAttachmentFilter(uploadIds: string[]): Record<string, unknown> {
  return {
    OR: uploadIds.map((uploadId) => ({
      images: {
        array_contains: [uploadId],
      },
    })),
  };
}

export async function GET(req: Request) {
  try {
    const config = await getConfig();
    if (!getFeatureFlags(config).uploads) {
      return NextResponse.json({ error: "Uploads are disabled" }, { status: 404 });
    }

    const user = await requireApiUser();

    const { searchParams } = new URL(req.url);
    const cursor = searchParams.get("cursor");
    const limitParam = searchParams.get("limit");
    const take = Math.min(Math.max(parseInt(limitParam || "", 10) || PAGE_SIZE, 1), 100);

    const uploads = await prisma.upload.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        key: true,
        kind: true,
        filename: true,
        mimeType: true,
        size: true,
        createdAt: true,
      },
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    }) as Array<{
      id: string;
      key: string;
      kind: string | null;
      filename: string | null;
      mimeType: string | null;
      size: number | null;
      createdAt: Date;
    }>;

    const hasMore = uploads.length > take;
    if (hasMore) uploads.pop();

    const nextCursor = hasMore ? uploads[uploads.length - 1].id : null;

    return NextResponse.json({
      uploads: uploads.map((upload) => {
        const fallbackMimeType = getMimeType(upload.key.split(".").pop()?.toLowerCase() || "");
        return {
          ...upload,
          kind: upload.kind || getUploadKind(upload.mimeType || fallbackMimeType),
          mimeType: upload.mimeType || fallbackMimeType,
        };
      }),
      nextCursor,
    });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to list uploads", "List uploads error:");
  }
}

export async function DELETE(req: Request) {
  try {
    const config = await getConfig();
    if (!getFeatureFlags(config).uploads) {
      return NextResponse.json({ error: "Uploads are disabled" }, { status: 404 });
    }

    const user = await requireApiUser();

    const body = await req.json();
    const { ids, all } = body as { ids?: string[]; all?: boolean };

    if (!all && (!ids || ids.length === 0)) {
      throw badRequest("Provide ids array or all: true");
    }

    const where = all
      ? { userId: user.id }
      : { userId: user.id, id: { in: ids } };

    const { deleted, deletedIds } = await deleteUploadsForWhere(prisma, where);

    if (deletedIds.length > 0) {
      const deletedIdSet = new Set(deletedIds);
      const messageBatches = await Promise.all(
        chunkArray(deletedIds, MESSAGE_ATTACHMENT_FILTER_BATCH_SIZE).map((deletedIdBatch) =>
          prisma.message.findMany({
            where: {
              role: "user",
              images: { not: Prisma.JsonNull },
              chat: {
                userId: user.id,
              },
              ...buildMessageAttachmentFilter(deletedIdBatch),
            },
            select: { id: true, images: true },
          }) as Promise<Array<{ id: string; images: unknown }>>
        )
      );

      const messagesWithAttachments = Array.from(
        new Map(
          messageBatches
            .flat()
            .map((message) => [message.id, message] as const)
        ).values()
      );

      const updates = messagesWithAttachments.flatMap((message) => {
        const attachmentIds = Array.isArray(message.images)
          ? message.images.filter((id): id is string => typeof id === "string")
          : [];
        const filteredIds = attachmentIds.filter((id) => !deletedIdSet.has(id));

        if (filteredIds.length === attachmentIds.length) {
          return [];
        }

        return [{
          where: { id: message.id },
          data: {
            images: filteredIds.length > 0
              ? (filteredIds as unknown as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          },
        }];
      });

      for (const batch of chunkArray(updates, MESSAGE_UPDATE_BATCH_SIZE)) {
        if (batch.length === 0) {
          continue;
        }

        await prisma.$transaction(
          batch.map((update) =>
            prisma.message.update({
              where: update.where,
              data: update.data,
            })
          )
        );
      }
    }

    return NextResponse.json({ deleted });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to delete uploads", "Delete uploads error:");
  }
}
