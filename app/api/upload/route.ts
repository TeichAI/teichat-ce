import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { createHash, randomUUID } from "crypto";
import { prisma } from "@/lib/db";
import { getConfig, getFeatureFlags } from "@/lib/config";
import { getS3Bucket, getS3Client } from "@/lib/s3";
import { getMimeType, getUploadKind } from "@/lib/upload";
import { badRequest, requireApiUser, toApiErrorResponse } from "@/lib/api";

const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/jpg", "image/gif", "image/webp"];
const ALLOWED_TEXT_TYPES = [
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/json",
  "application/xml",
  "text/xml",
  "application/yaml",
  "text/yaml",
  "application/x-yaml",
  "application/javascript",
  "application/typescript",
  "application/sql",
  "application/x-sh",
  "application/x-httpd-php",
  "text/jsx",
  "text/tsx",
  "text/x-python",
  "text/x-java-source",
  "text/x-c",
  "text/x-c++src",
  "text/rust",
  "text/x-go",
  "text/x-ruby",
];
const MAX_SIZE = 10 * 1024 * 1024; // 10MB

// Magic byte signatures for image validation
const MAGIC_BYTES: Record<string, { offset: number; bytes: number[] }[]> = {
  "image/png": [{ offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47] }],
  "image/jpeg": [{ offset: 0, bytes: [0xff, 0xd8, 0xff] }],
  "image/jpg": [{ offset: 0, bytes: [0xff, 0xd8, 0xff] }],
  "image/gif": [{ offset: 0, bytes: [0x47, 0x49, 0x46, 0x38] }],
  "image/webp": [
    { offset: 0, bytes: [0x52, 0x49, 0x46, 0x46] },
    { offset: 8, bytes: [0x57, 0x45, 0x42, 0x50] },
  ],
};

function validateImageBuffer(buffer: Buffer, declaredType: string): boolean {
  const signatures = MAGIC_BYTES[declaredType];
  if (!signatures) return false;

  for (const sig of signatures) {
    if (buffer.length < sig.offset + sig.bytes.length) return false;
    for (let i = 0; i < sig.bytes.length; i++) {
      if (buffer[sig.offset + i] !== sig.bytes[i]) return false;
    }
  }
  return true;
}

export async function POST(req: Request) {
  try {
    const config = await getConfig();
    if (!getFeatureFlags(config).uploads) {
      return NextResponse.json({ error: "Uploads are disabled" }, { status: 404 });
    }

    const user = await requireApiUser();

    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      throw badRequest("No file provided");
    }

    const fileType = file.type || getMimeType(file.name.split(".").pop() || "");
    const fileKind = getUploadKind(fileType);
    const isAllowedTextType =
      fileType.startsWith("text/") || ALLOWED_TEXT_TYPES.includes(fileType);

    if (
      !ALLOWED_IMAGE_TYPES.includes(fileType) &&
      !isAllowedTextType
    ) {
      throw badRequest("Invalid file type. Allowed: common image and text formats");
    }

    if (file.size > MAX_SIZE) {
      throw badRequest("File too large. Maximum size is 10MB");
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    if (fileKind === "unknown") {
      throw badRequest("Unsupported file type");
    }

    // Validate magic bytes match the declared MIME type for images
    if (fileKind === "image" && !validateImageBuffer(buffer, fileType)) {
      throw badRequest("File content does not match declared image type");
    }

    if (fileKind === "text") {
      try {
        new TextDecoder("utf-8", { fatal: true }).decode(buffer);
      } catch {
        throw badRequest("Text files must be valid UTF-8");
      }
    }

    const hash = createHash("sha256").update(buffer).digest("hex");

    // Check if an upload with this hash already exists (any user)
    const existing = await prisma.upload.findFirst({
      where: { hash },
    });

    let key: string;

    if (existing) {
      // Reuse the same S3 key — no need to upload again
      key = existing.key;
    } else {
      // New file — upload to S3
      const ext = file.name.split(".").pop() || (fileKind === "image" ? "png" : "txt");
      key = `uploads/${randomUUID()}.${ext}`;

      const s3 = getS3Client();
      await s3.send(
        new PutObjectCommand({
          Bucket: getS3Bucket(),
          Key: key,
          Body: buffer,
          ContentType: fileType,
        })
      );
    }

    // Create a new Upload record for this user
    const upload = await prisma.upload.create({
      data: {
        key,
        hash,
        kind: fileKind,
        filename: file.name || null,
        mimeType: fileType || null,
        size: file.size,
        userId: user.id,
      },
    });

    return NextResponse.json({
      id: upload.id,
      attachment: {
        id: upload.id,
        kind: upload.kind,
        filename: upload.filename,
        mimeType: upload.mimeType,
        size: upload.size,
      },
    });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to upload file", "Upload error:");
  }
}
