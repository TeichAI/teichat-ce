import { redirect } from "next/navigation";
import { SUPER_USER_ROLE, getCurrentDbUser, isOnboardingRequired } from "@/lib/user/auth";
import { buildLoginUrl, buildOnboardingUrl } from "@/lib/auth-routing";

export async function requireCompletedOnboarding(callbackUrl: string) {
  if (await isOnboardingRequired()) {
    redirect(buildOnboardingUrl(callbackUrl));
  }
}

export async function requireAuthenticatedPageSession(callbackUrl: string) {
  await requireCompletedOnboarding(callbackUrl);

  const user = await getCurrentDbUser();

  if (!user) {
    redirect(buildLoginUrl(callbackUrl));
  }

  return user;
}

export async function requireSuperUserPageSession(callbackUrl: string) {
  const user = await requireAuthenticatedPageSession(callbackUrl);

  if (user.role !== SUPER_USER_ROLE) {
    redirect("/chat/new");
  }

  return user;
}
