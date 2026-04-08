"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm({
  callbackUrl,
  huggingFaceEnabled,
  registerHref,
}: {
  callbackUrl: string;
  huggingFaceEnabled: boolean;
  registerHref: string;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isHuggingFaceLoading, setIsHuggingFaceLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
        redirectTo: callbackUrl,
      });

      if (result?.error) {
        setError("Invalid email or password");
        return;
      }

      window.location.assign(result?.url || callbackUrl);
    } catch (submitError) {
      console.error("Login failed:", submitError);
      setError("Unable to sign in right now");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleHuggingFace = async () => {
    setError(null);
    setIsHuggingFaceLoading(true);

    try {
      await signIn("huggingface", {
        redirectTo: callbackUrl,
      });
    } catch (submitError) {
      console.error("Hugging Face sign-in failed:", submitError);
      setError("Unable to start Hugging Face sign-in");
      setIsHuggingFaceLoading(false);
    }
  };

  return (
    <>
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Your password"
            required
          />
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Signing in...
            </>
          ) : (
            "Sign in"
          )}
        </Button>
      </form>

      {huggingFaceEnabled ? (
        <>
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border/40" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-3 text-muted-foreground">or</span>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={handleHuggingFace}
            disabled={isHuggingFaceLoading}
          >
            {isHuggingFaceLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Redirecting...
              </>
            ) : (
              "Continue with Hugging Face"
            )}
          </Button>
        </>
      ) : null}

      <p className="text-center text-sm text-muted-foreground">
        Need an account?{" "}
        <a href={registerHref} className="text-primary hover:underline">
          Register
        </a>
      </p>
    </>
  );
}
