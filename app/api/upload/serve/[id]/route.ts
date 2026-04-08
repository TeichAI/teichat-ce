import { getCurrentDbUser } from "@/lib/user/auth";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getConfig, getFeatureFlags } from "@/lib/config";
import { getS3Client, getS3Bucket } from "@/lib/s3";
import { prisma } from "@/lib/db";
import { getMimeType, getUploadServeHeaders } from "@/lib/upload";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const config = await getConfig();
    if (!getFeatureFlags(config).uploads) {
      return new Response("Not found", { status: 404 });
    }

    const user = await getCurrentDbUser();
    if (!user) {
      return new Response("Unauthorized", { status: 401 });
    }

    const { id } = await params;

    // Look up the upload and verify ownership
    const upload = await prisma.upload.findFirst({
      where: {
        id,
        userId: user.id,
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
      headers: getUploadServeHeaders(
        contentType,
        "private, max-age=31536000, immutable",
        upload.filename
      ),
    });
  } catch (error) {
    console.error("Serve upload error:", error);
    return new Response("Not found", { status: 404 });
  }
}
