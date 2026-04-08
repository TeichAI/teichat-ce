import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { PrismaClient } from "@prisma/client";
import { getS3Bucket, getS3Client } from "@/lib/s3";

export async function deleteUploadsForWhere(
  prisma: PrismaClient,
  where: { userId: string } | { userId: string; id: { in: string[] } }
) {
  const uploads = await prisma.upload.findMany({ where });

  if (uploads.length === 0) {
    return { deleted: 0, deletedIds: [] as string[] };
  }

  const s3 = getS3Client();
  const bucket = getS3Bucket();
  const deletedIds = new Set<string>();

  for (const upload of uploads) {
    const shouldDeleteFromS3 = await prisma.$transaction(async (tx) => {
      await tx.upload.delete({ where: { id: upload.id } });

      const otherRefs = await tx.upload.count({
        where: { key: upload.key },
      });

      return otherRefs === 0;
    });

    if (shouldDeleteFromS3) {
      try {
        await s3.send(
          new DeleteObjectCommand({ Bucket: bucket, Key: upload.key })
        );
      } catch (s3Err) {
        console.error(`Failed to delete S3 object ${upload.key}:`, s3Err);
      }
    }

    deletedIds.add(upload.id);
  }

  return {
    deleted: deletedIds.size,
    deletedIds: Array.from(deletedIds),
  };
}
