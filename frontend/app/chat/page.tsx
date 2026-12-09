import { notFound, redirect } from "next/navigation";
import { CHAT_ENABLED } from "@/lib/features";

// The chat is a popup now (components/ChatWidget.tsx). An old /chat link opens it over the checker;
// while the chat is off (lib/features.ts) /chat is a 404.
export default function ChatPage() {
  if (!CHAT_ENABLED) notFound();
  redirect("/check#ask");
}
