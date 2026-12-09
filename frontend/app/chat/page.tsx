import { notFound } from "next/navigation";
import { CHAT_ENABLED } from "@/lib/features";
import { ChatClient } from "./ChatClient";

// Hidden for now (lib/features.ts): /chat answers 404 until CHAT_ENABLED is true.
export default function ChatPage() {
  if (!CHAT_ENABLED) notFound();
  return <ChatClient />;
}
