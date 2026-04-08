import type { Metadata, Viewport } from "next";
import "@fortawesome/fontawesome-free/css/all.css";
import "./globals.css";
import { Providers } from "@/components/providers";
import {
  APP_DESCRIPTION,
  APP_NAME,
  buildOpenGraphMetadata,
  buildTwitterMetadata,
} from "@/lib/metadata";

const configuredSiteUrl =
  process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL;

const metadataBase = (() => {
  if (!configuredSiteUrl) return undefined;

  try {
    return new URL(configuredSiteUrl);
  } catch {
    return undefined;
  }
})();

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase,
  applicationName: APP_NAME,
  title: {
    default: APP_NAME,
    template: `%s | ${APP_NAME}`,
  },
  description: APP_DESCRIPTION,
  category: "technology",
  referrer: "origin-when-cross-origin",
  formatDetection: {
    telephone: false,
  },
  openGraph: buildOpenGraphMetadata(undefined, APP_DESCRIPTION),
  twitter: buildTwitterMetadata(undefined, APP_DESCRIPTION),
  icons: {
    icon: "/icons/teich.svg",
    shortcut: "/icons/teich.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: APP_NAME,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
