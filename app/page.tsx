import { redirect } from "next/navigation";
import { isOnboardingRequired } from "@/lib/user/auth";
import {
  DEFAULT_AUTHENTICATED_REDIRECT,
  buildOnboardingUrl,
} from "@/lib/auth-routing";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (await isOnboardingRequired()) {
    redirect(buildOnboardingUrl(DEFAULT_AUTHENTICATED_REDIRECT));
  }

  redirect(DEFAULT_AUTHENTICATED_REDIRECT);
}
