import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isOnboardingRequired } from "@/lib/user/auth";
import { AuthShell } from "@/components/auth/AuthShell";
import { RegisterForm } from "@/components/auth/RegisterForm";
import {
  DEFAULT_AUTHENTICATED_REDIRECT,
  buildLoginUrl,
  getSafeCallbackUrl,
} from "@/lib/auth-routing";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const session = await auth();
  const { callbackUrl } = await searchParams;
  const redirectUrl = getSafeCallbackUrl(callbackUrl);

  if (!(await isOnboardingRequired())) {
    if (session?.user?.id) {
      redirect(redirectUrl);
    }

    redirect(buildLoginUrl(redirectUrl));
  }

  return (
    <AuthShell
      title="Initial Setup"
      description="Create the first account for this Teichat instance. This user will be granted the super user role."
    >
      <RegisterForm
        callbackUrl={redirectUrl || DEFAULT_AUTHENTICATED_REDIRECT}
        huggingFaceEnabled={false}
        submitPath="/api/setup/onboarding"
        submitLabel="Create super user"
        submittingLabel="Creating super user..."
      />
    </AuthShell>
  );
}
