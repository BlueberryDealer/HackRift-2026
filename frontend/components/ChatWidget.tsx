"use client";

// "Ask Scholaria": the chat as a popup on every app page, in place of its own /chat page.
// A round launcher sits bottom right; it opens a 400px panel above it (a full-screen sheet on a
// phone). The conversation lives in memory only, so it carries across pages and is gone on reload:
// nothing the student types is saved. It reads the form's answers but never changes them.
// Shown while CHAT_ENABLED (lib/features.ts) is on, which it is unless switched off.
// The landing page is static HTML (public/home.html), so it shows this same panel in a frame:
// /chat/embed renders it with `embedded`, always open and filling the frame. There, closing it tells
// the landing page to hide the frame, and award links open in the main window.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { StatusChip } from "@/components/Badges";
import { api, profileStore } from "@/lib/api";
import { plainMissing, plainReason } from "@/lib/plain";
import type { ChatScheme, StudentProfile } from "@/lib/types";

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
  schemes?: ChatScheme[];
  suggestions?: string[];
};

const GREETING: ChatMessage = {
  role: "assistant",
  text: "Hi, I'm Scholaria. Tell me your university and course, or ask about any scholarship, bursary or grant, and I'll check it against each award's published rules.",
  suggestions: ["Which awards suit me?", "Show me bursaries at SIT", "What documents do I need?"],
};

function Icon({ d, className = "size-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
const CHAT = "M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4H6.5A2.5 2.5 0 0 1 4 13.5z";
const CLOSE = "M6 6l12 12M18 6 6 18";
const RESTART = "M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4";
const SEND = "M5 12h13M13 6l6 6-6 6";

function formatMessage(text: string) {
  return text.split("\n").map((line, i) => {
    // Convert **bold** text
    const parts = line.split(/(\*\*.*?\*\*)/g);

    return (
      <p key={i}>
        {parts.map((part, j) =>
          part.startsWith("**") && part.endsWith("**") ? (
            <strong key={j}>{part.slice(2, -2)}</strong>
          ) : (
            part
          )
        )}
      </p>
    );
  });
}

function SchemeCard({ s, linkTarget }: { s: ChatScheme; linkTarget?: "_top" }) {
  const checks = s.missing.map(plainMissing);
  const official = s.application_url ?? s.source_url;
  return (
    <article className="rounded-xl border border-line bg-bg p-3.5 text-[13px] leading-relaxed">
      <div className="flex items-start justify-between gap-3">
        <Link href={`/awards/${encodeURIComponent(s.id)}`} target={linkTarget} className="text-sm font-medium leading-snug text-ink underline-offset-4 hover:underline">
          {s.name}
        </Link>
        <span className="flex-none">
          <StatusChip status={s.status} />
        </span>
      </div>
      {s.reasons.length > 0 && (
        <ul className="mt-2 space-y-1 text-muted">
          {s.reasons.slice(0, 2).map((r, i) => (
            <li key={i} className="flex gap-2">
              <span aria-hidden className="mt-[7px] size-1.5 flex-none rounded-full bg-ok" />
              {plainReason(r)}
            </li>
          ))}
        </ul>
      )}
      {(checks.length > 0 || s.required_documents.length > 0) && (
        <details className="group mt-1">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-medium text-ink [&::-webkit-details-marker]:hidden">
            <Icon d="M9 6l6 6-6 6" className="size-3.5 transition-transform group-open:rotate-90" />
            What to check and what to send
          </summary>
          <div className="space-y-2 pb-1 text-muted">
            {checks.length > 0 && (
              <ul className="space-y-1">
                {checks.map((c, i) => (
                  <li key={i}>Check: {c}</li>
                ))}
              </ul>
            )}
            {s.required_documents.length > 0 && (
              <ul className="space-y-1">
                {s.required_documents.map((d, i) => (
                  <li key={i}>Send: {d}</li>
                ))}
              </ul>
            )}
          </div>
        </details>
      )}
      <div className="mt-1 flex flex-wrap gap-x-4 font-medium">
        <Link href={`/awards/${encodeURIComponent(s.id)}`} target={linkTarget} className="inline-flex min-h-11 items-center text-ink underline underline-offset-4 decoration-line hover:decoration-ink">
          How to apply
        </Link>
        {official && (
          <a href={official} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-ink underline underline-offset-4 decoration-line hover:decoration-ink">
            Official page ↗
          </a>
        )}
      </div>
    </article>
  );
}

export function ChatWidget({ embedded = false }: { embedded?: boolean }) {
  const [open, setOpen] = useState(embedded);
  const [messages, setMessages] = useState<ChatMessage[]>([GREETING]);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [fromForm, setFromForm] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const launcher = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);

  // Open from a link: any URL ending in #ask.
  useEffect(() => {
    if (embedded) {
      // The landing page says when it shows the frame again: put the cursor back in the field.
      const onMessage = (e: MessageEvent) => {
        if (e.origin === window.location.origin && e.data?.type === "scholaria-chat-shown") field.current?.focus();
      };
      window.addEventListener("message", onMessage);
      // Tell the landing page the panel is ready, so it can hand over focus now rather than on load.
      window.parent.postMessage({ type: "scholaria-chat-ready" }, window.location.origin);
      return () => window.removeEventListener("message", onMessage);
    }
    const fromHash = () => window.location.hash === "#ask" && setOpen(true);
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [embedded]);

  // On open: read the form's answers (once per conversation), focus the field, lock the page on a phone.
  useEffect(() => {
    if (!open) return;
    if (messages.length === 1) {
      const saved = profileStore.load();
      setProfile(saved);
      setFromForm(saved?.university ?? null);
    }
    field.current?.focus();
    const phone = !embedded && window.matchMedia("(max-width: 639px)").matches;
    if (phone) document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keep the newest message in view.
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading, open]);

  const close = useCallback(() => {
    if (embedded) {
      window.parent.postMessage({ type: "scholaria-chat-close" }, window.location.origin);
      return;
    }
    setOpen(false);
    if (window.location.hash === "#ask") history.replaceState(null, "", window.location.pathname + window.location.search);
    requestAnimationFrame(() => launcher.current?.focus());
  }, [embedded]);

  function restart() {
    const saved = profileStore.load();
    setProfile(saved);
    setFromForm(saved?.university ?? null);
    setMessages([GREETING]);
    setInput("");
    setError("");
    field.current?.focus();
  }

  async function send(text: string) {
    const question = text.trim();
    if (!question || loading) return;
    setInput("");
    setError("");
    setMessages((m) => [...m, { role: "user", text: question }]);
    setLoading(true);
    try {
      const r = await api.chat(question, profile);
      if (r.profile) setProfile(r.profile);
      setMessages((m) => [...m, { role: "assistant", text: r.reply, schemes: r.schemes ?? [], suggestions: r.suggestions ?? [] }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
      field.current?.focus();
    }
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void send(input);
  }

  const last = messages.length - 1;
  const iconButton = "inline-grid size-11 place-items-center rounded-full text-ink transition hover:bg-surface-2 active:scale-95 disabled:opacity-40";

  return (
    <div className="print:hidden">
      {!open && !embedded && (
        <button
          ref={launcher}
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className="fixed bottom-4 right-4 z-40 inline-flex h-14 items-center gap-2.5 rounded-full bg-brand pl-4 pr-4 text-[15px] font-medium text-brand-ink shadow-[0_8px_28px_rgb(0_0_0/0.18)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgb(0_0_0/0.22)] active:translate-y-0 sm:bottom-6 sm:right-6 sm:pr-5"
        >
          <Icon d={CHAT} className="size-6 text-accent" />
          <span className="sr-only sm:not-sr-only">Ask Scholaria</span>
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-labelledby="chat-title"
          className={embedded ? "fixed inset-0 flex flex-col bg-bg" : "fixed inset-0 z-[60] flex flex-col bg-bg sm:inset-auto sm:bottom-6 sm:right-6 sm:h-[min(680px,calc(100dvh-112px))] sm:w-[400px] sm:origin-bottom-right sm:rounded-[20px] sm:border sm:border-line sm:shadow-[0_24px_64px_rgb(0_0_0/0.18)] animate-[chat-in_220ms_cubic-bezier(.2,.8,.2,1)] motion-reduce:animate-none"}
        >
          <header className="flex items-center gap-3 border-b border-line py-2 pl-4 pr-2">
            <span className="grid size-9 flex-none place-items-center rounded-full bg-brand">
              <Icon d={CHAT} className="size-[18px] text-accent" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="chat-title" className="text-[15px] font-medium leading-tight">Ask Scholaria</h2>
              <p className="truncate text-xs text-muted">
                {fromForm ? `Using your form answers · ${fromForm}` : "Checks each award's published rules"}
              </p>
            </div>
            <button type="button" onClick={restart} disabled={loading || messages.length === 1} aria-label="Start a new chat" title="Start a new chat" className={iconButton}>
              <Icon d={RESTART} className="size-[18px]" />
            </button>
            <button type="button" onClick={close} aria-label="Close chat" className={iconButton}>
              <Icon d={CLOSE} />
            </button>
          </header>

          <div ref={log} role="log" aria-live="polite" className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-5">
            {messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="flex justify-end">
                  <p className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md bg-brand px-3.5 py-2.5 text-sm leading-relaxed text-brand-ink">{m.text}</p>
                </div>
              ) : (
                <div key={i} className="space-y-3">
                  <div className="max-w-[92%] rounded-2xl rounded-bl-md bg-surface-2 px-3.5 py-2.5 text-sm leading-relaxed text-ink [&_p]:my-1">
                    {formatMessage(m.text)}
                  </div>
                  {m.schemes && m.schemes.length > 0 && (
                    <div className="space-y-2">
                      {m.schemes.map((s) => (
                        <SchemeCard key={s.id} s={s} linkTarget={embedded ? "_top" : undefined} />
                      ))}
                    </div>
                  )}
                  {i === last && !loading && m.suggestions && m.suggestions.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {m.suggestions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => void send(s)}
                          className="min-h-11 rounded-full border border-line bg-bg px-3.5 text-left text-[13px] font-medium text-ink transition hover:-translate-y-px hover:border-ink active:translate-y-0"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ),
            )}
            {loading && (
              <div className="inline-flex items-center gap-1 rounded-2xl rounded-bl-md bg-surface-2 px-4 py-3.5" role="status">
                <span className="sr-only">Scholaria is checking the awards</span>
                {[0, 1, 2].map((d) => (
                  <span key={d} aria-hidden className="size-1.5 rounded-full bg-muted animate-[chat-dot_1.2s_ease-in-out_infinite] motion-reduce:animate-none" style={{ animationDelay: `${d * 0.15}s` }} />
                ))}
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="border-t border-line bg-no-bg px-4 py-2.5 text-[13px] text-no">
              {error}
            </p>
          )}

          <form onSubmit={onSubmit} className="border-t border-line p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <div className="flex items-center gap-2 rounded-full border border-line bg-bg py-0.5 pl-4 pr-0.5 transition focus-within:border-ink focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ink)_12%,transparent)]">
              <input
                ref={field}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about an award or your situation"
                aria-label="Your message"
                maxLength={1000}
                className="min-w-0 flex-1 bg-transparent py-2 text-[15px] text-ink outline-none! placeholder:text-muted"
              />
              <button type="submit" disabled={loading || !input.trim()} aria-label="Send" className="inline-grid size-11 flex-none place-items-center rounded-full bg-brand text-brand-ink transition hover:-translate-y-px active:translate-y-0 disabled:translate-y-0 disabled:opacity-30">
                <Icon d={SEND} className="size-[18px]" />
              </button>
            </div>
            <p className="mt-2 px-1 text-[11px] leading-snug text-muted">
              Guidance from published criteria; the provider decides. Nothing you type is saved.
            </p>
          </form>
        </section>
      )}
    </div>
  );
}
