import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getRedisClient } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function GET() {
  const checks: Record<string, { status: string; latency_ms?: number; error?: string }> = {};
  let healthy = true;

  // Check PostgreSQL
  const dbStart = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = { status: "healthy", latency_ms: Date.now() - dbStart };
  } catch (e) {
    healthy = false;
    checks.database = {
      status: "unhealthy",
      latency_ms: Date.now() - dbStart,
      error: e instanceof Error ? e.message : "Unknown error",
    };
  }

  // Check Redis
  const redis = getRedisClient();
  if (!redis) {
    checks.redis = { status: "not_configured" };
  } else {
    const redisStart = Date.now();
    try {
      await redis.ping();
      checks.redis = { status: "healthy", latency_ms: Date.now() - redisStart };
    } catch (e) {
      healthy = false;
      checks.redis = {
        status: "unhealthy",
        latency_ms: Date.now() - redisStart,
        error: e instanceof Error ? e.message : "Unknown error",
      };
    }
  }

  return NextResponse.json(
    { status: healthy ? "healthy" : "unhealthy", checks },
    { status: healthy ? 200 : 503 }
  );
}
