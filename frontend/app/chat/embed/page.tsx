import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChatWidget } from "@/components/ChatWidget";
import { CHAT_ENABLED } from "@/lib/features";

// The chat panel alone, for the frame the landing page (public/home.html) opens. The site's navbar
// and footer hide themselves here (components/HideOnEmbed.tsx). A 404 while the chat is off, which
// is also how the landing page knows not to show its chat button.
export const metadata: Metadata = { title: "Ask Scholaria", robots: { index: false } };

export default function ChatEmbedPage() {
  if (!CHAT_ENABLED) notFound();
  return <ChatWidget embedded />;
}
