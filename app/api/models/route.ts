import { NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/user/auth";
import { getModelCatalog } from "@/lib/model-catalog";

export async function GET() {
  try {
    const userId = await getCurrentUserId();
    const { models, companyOrder } = await getModelCatalog();

    return NextResponse.json(
      {
        models,
        companyOrder,
        isAuthenticated: !!userId,
      },
      {
        headers: {
          "Cache-Control": "no-store, private",
        },
      }
    );
  } catch (error) {
    console.error("Models API error:", error);
    return NextResponse.json(
      { error: "Failed to fetch models" },
      { status: 500 }
    );
  }
}
