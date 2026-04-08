"use client";

import { SessionProvider } from "next-auth/react";
import { Toaster } from "react-hot-toast";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      {children}
      <Toaster
        position="top-right"
        gutter={12}
        containerStyle={{
          top: 20,
          right: 20,
        }}
        toastOptions={{
          duration: 4000,
          style: {
            background: "rgba(21, 21, 24, 0.95)",
            backdropFilter: "blur(12px)",
            color: "#EBEBEF",
            border: "1px solid rgba(34, 34, 38, 0.8)",
            borderRadius: "12px",
            padding: "14px 18px",
            fontSize: "14px",
            fontWeight: "500",
            boxShadow: "0 8px 24px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.04)",
            maxWidth: "400px",
          },
          success: {
            iconTheme: {
              primary: "#F07C38",
              secondary: "#0F0F12",
            },
            style: {
              background: "rgba(21, 21, 24, 0.95)",
              backdropFilter: "blur(12px)",
              border: "1px solid rgba(240, 124, 56, 0.25)",
              boxShadow: "0 8px 24px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(240, 124, 56, 0.08)",
            },
          },
          error: {
            iconTheme: {
              primary: "#E55B5B",
              secondary: "#0F0F12",
            },
            style: {
              background: "rgba(21, 21, 24, 0.95)",
              backdropFilter: "blur(12px)",
              border: "1px solid rgba(229, 91, 91, 0.35)",
              boxShadow: "0 8px 24px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(229, 91, 91, 0.12)",
            },
          },
        }}
      />
    </SessionProvider>
  );
}
