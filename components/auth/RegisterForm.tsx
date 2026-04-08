"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function RegisterForm({
  callbackUrl,
  huggingFaceEnabled,
  loginHref = null,
  submitPath = "/api/auth/register",
  submitLabel = "Create account",
  submittingLabel = "Creating account...",
}: {
  callbackUrl: string;
  huggingFaceEnabled: boolean;
  loginHref?: string | null;
  submitPath?: string;
  submitLabel?: string;
  submittingLabel?: string;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isHuggingFaceLoading, setIsHuggingFaceLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const normalizedPassword = password.trim();

    if (normalizedPassword.length < 8) {
      setError("Use at least 8 characters for your password");
      return;
    }

    if (normalizedPassword !== confirmPassword.trim()) {
      setError("Passwords do not match");
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch(submitPath, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          email,
          password: normalizedPassword,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setError(data?.error || "Failed to create account");
        return;
      }

      const result = await signIn("credentials", {
        email,
        password: normalizedPassword,
        redirect: false,
        redirectTo: callbackUrl,
      });

      if (result?.error) {
        setError("Account created, but automatic sign-in failed");
        return;
      }

      window.location.assign(result?.url || callbackUrl);
    } catch (submitError) {
      console.error("Registration failed:", submitError);
      setError("Unable to create your account right now");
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
          <Label htmlFor="name">Name</Label>
          <Input
            id="name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Optional"
          />
        </div>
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
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Use at least 8 characters"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm-password">Confirm Password</Label>
          <Input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="Repeat your password"
            required
          />
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {submittingLabel}
            </>
          ) : (
            submitLabel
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
              "Sign up with Hugging Face"
            )}
          </Button>
        </>
      ) : null}

      {loginHref ? (
        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <a href={loginHref} className="text-primary hover:underline">
            Login
          </a>
        </p>
      ) : null}
    </>
  );
}
