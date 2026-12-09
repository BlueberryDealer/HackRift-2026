// Switches for features that are built but not shown yet.

/**
 * The "Ask Scholaria" chat popup (components/ChatWidget.tsx). Off until the team decides to show
 * it: no launcher appears and /chat is a 404. Turn it on by setting NEXT_PUBLIC_CHAT_ENABLED=1
 * (frontend/.env.local for your own machine, or the Vercel project's environment variables for
 * the live site), then rebuild. The /api/chat route keeps working either way.
 */
export const CHAT_ENABLED = process.env.NEXT_PUBLIC_CHAT_ENABLED === "1";
