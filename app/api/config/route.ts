import { NextResponse } from "next/server";
import { getConfig, getFeatureFlags, isGuestModeEnabled } from "@/lib/config";

export async function GET() {
  try {
    const config = await getConfig();
    const features = getFeatureFlags(config);
    
    // Only send non-sensitive config data
    return NextResponse.json({
      auth: {
        registration: config.auth.registration,
        guestMode: isGuestModeEnabled(config),
      },
      features: {
        search: features.search,
        codeExecution: features.codeExecution,
        uploads: features.uploads,
      },
      huggingfaceAuth: !!(process.env.HUGGINGFACE_CLIENT_ID && process.env.HUGGINGFACE_CLIENT_SECRET),
      turnstile: {
        enabled: !!(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY),
        siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || null,
      },
    });
  } catch (error) {
    console.error("Config error:", error);
    return NextResponse.json(
      { error: "Failed to load configuration" },
      { status: 500 }
    );
  }
}
