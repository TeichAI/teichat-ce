import type { Metadata } from "next";
import { ChatShell } from "@/components/chat/ChatShell";
import { requireSuperUserPageSession } from "@/lib/auth-guard";
import {
  buildOpenGraphMetadata,
  buildTwitterMetadata,
} from "@/lib/metadata";

const title = "Admin";
const description = "Administer your Teichat instance.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: buildOpenGraphMetadata(title, description),
  twitter: buildTwitterMetadata(title, description),
};

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireSuperUserPageSession("/admin");
  return <ChatShell>{children}</ChatShell>;
}
