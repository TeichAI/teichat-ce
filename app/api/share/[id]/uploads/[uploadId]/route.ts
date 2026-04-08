import { GetObjectCommand } from "@aws-sdk/client-s3";
import { prisma } from "@/lib/db";
import { getConfig, getFeatureFlags } from "@/lib/config";
import { getMessageUploadIds } from "@/lib/chat";
import { getMimeType, getUploadServeHeaders } from "@/lib/upload";
import { getS3Bucket, getS3Client } from "@/lib/s3";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string; uploadId: string }> }
) {
  try {
    const config = await getConfig();
    if (!getFeatureFlags(config).uploads) {
      return new Response("Not found", { status: 404 });
    }

    const { id, uploadId } = await params;

    const chat = await prisma.chat.findFirst({
      where: {
        id,
        sharedAt: {
          not: null,
        },
      },
      select: {
        userId: true,
        sharedAt: true,
      },
    });

    if (!chat?.sharedAt) {
      return new Response("Not found", { status: 404 });
    }

    const messages = await prisma.message.findMany({
      where: {
        chatId: id,
        createdAt: {
          lte: chat.sharedAt,
        },
      },
      select: {
        images: true,
      },
    }) as Array<{ images: unknown }>;

    const isUploadInChat = messages.some((message) =>
      getMessageUploadIds(message.images).includes(uploadId)
    );

    if (!isUploadInChat) {
      return new Response("Not found", { status: 404 });
    }

    const upload = await prisma.upload.findFirst({
      where: {
        id: uploadId,
        userId: chat.userId,
      },
    });

    if (!upload) {
      return new Response("Not found", { status: 404 });
    }

    const ext = upload.key.split(".").pop()?.toLowerCase() || "";
    const contentType = upload.mimeType || (ext ? getMimeType(ext) : "application/octet-stream");

    const s3 = getS3Client();
    const response = await s3.send(
      new GetObjectCommand({
        Bucket: getS3Bucket(),
        Key: upload.key,
      })
    );

    if (!response.Body) {
      return new Response("Not found", { status: 404 });
    }

    const bytes = await response.Body.transformToByteArray();

    return new Response(Buffer.from(bytes), {
      headers: getUploadServeHeaders(contentType, "no-store", upload.filename),
    });
  } catch (error) {
    console.error("Serve shared upload error:", error);
    return new Response("Not found", { status: 404 });
  }
}
