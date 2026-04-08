import { describe, expect, it } from "vitest";
import {
  DEFAULT_AUTHENTICATED_REDIRECT,
  buildLoginUrl,
  buildOnboardingUrl,
  buildRegisterUrl,
  getSafeCallbackUrl,
  ONBOARDING_ROUTE,
} from "../lib/auth-routing";

describe("auth routing helpers", () => {
  it("falls back to the default redirect for unsafe callback URLs", () => {
    expect(getSafeCallbackUrl(undefined)).toBe(DEFAULT_AUTHENTICATED_REDIRECT);
    expect(getSafeCallbackUrl("https://example.com")).toBe(DEFAULT_AUTHENTICATED_REDIRECT);
    expect(getSafeCallbackUrl("//evil.example")).toBe(DEFAULT_AUTHENTICATED_REDIRECT);
  });

  it("preserves safe in-app callback URLs", () => {
    expect(getSafeCallbackUrl("/chat/123")).toBe("/chat/123");
    expect(buildLoginUrl("/chat/123")).toBe("/login?callbackUrl=%2Fchat%2F123");
    expect(buildOnboardingUrl("/chat")).toBe(
      `${ONBOARDING_ROUTE}?callbackUrl=%2Fchat`
    );
    expect(buildRegisterUrl("/chat")).toBe("/register?callbackUrl=%2Fchat");
  });
});
