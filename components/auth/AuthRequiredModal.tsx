"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppConfig } from "@/hooks/useAppConfig";
import { buildLoginUrl, buildRegisterUrl } from "@/lib/auth-routing";

interface AuthRequiredModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description: string;
  callbackUrl?: string;
}

export function AuthRequiredModal({
  isOpen,
  onClose,
  title,
  description,
  callbackUrl = "/chat",
}: AuthRequiredModalProps) {
  const { config } = useAppConfig();
  const loginHref = buildLoginUrl(callbackUrl);
  const registerHref = buildRegisterUrl(callbackUrl);

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 px-4 backdrop-blur-sm">
      <div
        className="absolute inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#121216] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1 text-white/45 transition-colors hover:bg-white/5 hover:text-white/80"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="pr-8">
          <h2 className="text-xl font-semibold text-white">{title}</h2>
          <p className="mt-2 text-sm text-white/60">{description}</p>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link href={loginHref} className="flex-1" onClick={onClose}>
            <Button className="w-full">Login</Button>
          </Link>
          {config?.auth?.registration !== false && (
            <Link href={registerHref} className="flex-1" onClick={onClose}>
              <Button variant="outline" className="w-full">
                Register
              </Button>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
