import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldX } from "lucide-react";
import { auth } from "@/auth";
import { isOnboardingRequired } from "@/lib/user/auth";
import { AuthShell } from "@/components/auth/AuthShell";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { getConfig } from "@/lib/config";
import {
  DEFAULT_AUTHENTICATED_REDIRECT,
  buildLoginUrl,
  buildOnboardingUrl,
  getSafeCallbackUrl,
} from "@/lib/auth-routing";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const config = await getConfig();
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

  if (!config.auth.registration) {
    return (
      <div className="min-h-screen flex items-center justify-center auth-pattern p-4">
        <div className="fixed inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/5 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-primary/5 rounded-full blur-3xl" />
        </div>

        <Card className="w-full max-w-md relative animate-fade-in">
          <CardHeader className="text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-destructive/20 flex items-center justify-center">
              <ShieldX className="w-7 h-7 text-destructive" />
            </div>
            <CardTitle className="text-2xl font-semibold">
              Registration Disabled
            </CardTitle>
            <CardDescription>
              Registration is currently disabled. Please contact an administrator for access.
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex justify-center pt-2">
            <Link href={buildLoginUrl(redirectUrl)}>
              <Button variant="outline">Back to Login</Button>
            </Link>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <AuthShell
      title="Create Account"
      description={
        huggingFaceEnabled
          ? "Create a local account for Teichat CE, or continue with Hugging Face."
          : "Create a local account for Teichat CE."
      }
    >
      <RegisterForm
        callbackUrl={redirectUrl || DEFAULT_AUTHENTICATED_REDIRECT}
        huggingFaceEnabled={huggingFaceEnabled}
        loginHref={buildLoginUrl(redirectUrl)}
      />
    </AuthShell>
  );
}
