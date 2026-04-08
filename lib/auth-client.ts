"use client";

import { signOut } from "next-auth/react";

export async function signOutAndRedirect(redirectUrl = "/login") {
  try {
    await signOut({ redirectTo: redirectUrl });
  } finally {
    window.location.replace(redirectUrl);
  }
}
