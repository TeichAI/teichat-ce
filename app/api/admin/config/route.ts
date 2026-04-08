import { NextResponse } from "next/server";
import { requireApiSuperUser, toApiErrorResponse } from "@/lib/api";
import { getAdminSnapshot } from "@/lib/admin-config";

export async function GET() {
  try {
    await requireApiSuperUser();
    const snapshot = await getAdminSnapshot();
    return NextResponse.json(snapshot, {
      headers: {
        "Cache-Control": "no-store, private",
      },
    });
  } catch (error) {
    return toApiErrorResponse(error, "Failed to load admin configuration", "Admin config GET error:");
  }
}
