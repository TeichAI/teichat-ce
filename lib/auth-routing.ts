export const DEFAULT_AUTHENTICATED_REDIRECT = "/chat/new";
export const ONBOARDING_ROUTE = "/setup/onboarding";

export function getSafeCallbackUrl(callbackUrl?: string | null) {
  if (!callbackUrl || !callbackUrl.startsWith("/") || callbackUrl.startsWith("//")) {
    return DEFAULT_AUTHENTICATED_REDIRECT;
  }

  return callbackUrl;
}

export function buildLoginUrl(callbackUrl?: string | null) {
  const safeCallbackUrl = getSafeCallbackUrl(callbackUrl);
  return `/login?callbackUrl=${encodeURIComponent(safeCallbackUrl)}`;
}

export function buildOnboardingUrl(callbackUrl?: string | null) {
  const safeCallbackUrl = getSafeCallbackUrl(callbackUrl);
  return `${ONBOARDING_ROUTE}?callbackUrl=${encodeURIComponent(safeCallbackUrl)}`;
}

export function buildRegisterUrl(callbackUrl?: string | null) {
  const safeCallbackUrl = getSafeCallbackUrl(callbackUrl);
  return `/register?callbackUrl=${encodeURIComponent(safeCallbackUrl)}`;
}
