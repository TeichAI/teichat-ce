import type { Metadata } from "next";
import { ChatShell } from "@/components/chat/ChatShell";
import { requireCompletedOnboarding } from "@/lib/auth-guard";
import {
  buildChatDescription,
  buildOpenGraphMetadata,
  buildTwitterMetadata,
} from "@/lib/metadata";

const title = "New Chat";
const description = buildChatDescription(title);
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title,
  description,
  openGraph: buildOpenGraphMetadata(title, description),
  twitter: buildTwitterMetadata(title, description),
};

export default async function ChatLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireCompletedOnboarding("/chat/new");
  return <ChatShell>{children}</ChatShell>;
}
