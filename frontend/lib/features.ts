// Switches for features that can be turned off without removing their code.

/**
 * The "Ask Scholaria" chat popup (components/ChatWidget.tsx). On by default. To hide it again
 * (no button anywhere, /chat and /chat/embed answer 404), either change this line to `false`
 * or set NEXT_PUBLIC_CHAT_ENABLED=0 in the environment, then rebuild. The /api/chat route keeps
 * working either way.
 */
export const CHAT_ENABLED = process.env.NEXT_PUBLIC_CHAT_ENABLED !== "0";
