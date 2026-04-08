import type { PrismaClient } from "@prisma/client";
import { deleteUploadsForWhere } from "@/lib/upload-deletion";

/** Permanently remove a user and dependent rows (chats, logs, uploads, auth links). */
export async function deleteUserAndRelatedData(prisma: PrismaClient, userId: string) {
  await deleteUploadsForWhere(prisma, { userId });

  await prisma.$transaction([
    prisma.chat.deleteMany({
      where: { userId },
    }),
    prisma.usageLog.deleteMany({
      where: { userId },
    }),
    prisma.tokenUsageLog.deleteMany({
      where: { userId },
    }),
    prisma.upload.deleteMany({
      where: { userId },
    }),
    prisma.user.delete({
      where: { id: userId },
    }),
  ]);
}
