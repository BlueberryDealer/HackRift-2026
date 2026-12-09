"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Hides the site's navbar, footer and chat button on /chat/embed, the chat panel the landing page frames. */
export function HideOnEmbed({ children }: { children: ReactNode }) {
  return usePathname().startsWith("/chat/embed") ? null : <>{children}</>;
}
