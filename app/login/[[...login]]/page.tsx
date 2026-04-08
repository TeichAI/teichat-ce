import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isOnboardingRequired } from "@/lib/user/auth";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";
import {
  DEFAULT_AUTHENTICATED_REDIRECT,
  buildOnboardingUrl,
  buildRegisterUrl,
  getSafeCallbackUrl,
} from "@/lib/auth-routing";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const session = await auth();
  const huggingFaceEnabled = Boolean(
    process.env.HUGGINGFACE_CLIENT_ID && process.env.HUGGINGFACE_CLIENT_SECRET
  );
  const { callbackUrl } = await searchParams;
  const redirectUrl = getSafeCallbackUrl(callbackUrl);

  if (await isOnboardingRequired()) {
    redirect(buildOnboardingUrl(redirectUrl));
  }

  if (session?.user?.id) {
    redirect(redirectUrl);
  }

  return (
    <AuthShell
      title="Login"
      description={
        huggingFaceEnabled
          ? "Sign in with your email and password, or continue with Hugging Face."
          : "Sign in with your email and password."
      }
    >
      <LoginForm
        callbackUrl={redirectUrl || DEFAULT_AUTHENTICATED_REDIRECT}
        huggingFaceEnabled={huggingFaceEnabled}
        registerHref={buildRegisterUrl(redirectUrl)}
      />
    </AuthShell>
  );
}
