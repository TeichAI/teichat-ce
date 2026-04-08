import { S3Client } from "@aws-sdk/client-s3";

let s3ClientInstance: S3Client | null = null;

export function getS3Client() {
  if (!s3ClientInstance) {
    s3ClientInstance = new S3Client({
      region: process.env.S3_REGION || process.env.REGION || "auto",
      endpoint: process.env.S3_ENDPOINT || process.env.ENDPOINT,
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID || process.env.ACCESS_KEY_ID || "",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || process.env.SECRET_ACCESS_KEY || "",
      },
      forcePathStyle: true,
    });
  }

  return s3ClientInstance;
}

export function getS3Bucket() {
  return process.env.S3_BUCKET || process.env.BUCKET || "";
}
