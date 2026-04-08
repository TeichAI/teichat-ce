import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { buildLoginUrl } from "@/lib/auth-routing";

function isProtectedChatRoute(pathname: string) {
  return pathname.startsWith("/chat/") && pathname !== "/chat/new";
}

export default auth((req) => {
  if (isProtectedChatRoute(req.nextUrl.pathname) && !req.auth) {
    const callbackUrl = `${req.nextUrl.pathname}${req.nextUrl.search}`;
    const loginUrl = new URL(buildLoginUrl(callbackUrl), req.nextUrl.origin);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
