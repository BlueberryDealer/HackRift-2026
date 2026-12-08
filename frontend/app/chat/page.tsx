
"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { api, profileStore } from "@/lib/api";
import type { ChatScheme, StudentProfile } from "@/lib/types";

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
  schemes?: ChatScheme[];
  suggestions?: string[];
};

export default function ChatPage() {
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Hello! I'm Scholaria, your financial assistance guide. Ask me about scholarships, bursaries and grants available to Singapore university students.",
      suggestions: [
        "What financial schemes are suitable for me?",
        "Show me available bursaries",
        "What documents do I need?",
      ],
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Start from the form's answers if the student filled it in. The chat only reads them: its own
  // changes stay in this page, so it never overwrites or clears what /check and /results use.
  const [fromForm, setFromForm] = useState(false);
  useEffect(() => {
    const saved = profileStore.load();
    setProfile(saved);
    setFromForm(!!saved?.university);
  }, []);

  function startNewChat() {
    setProfile(profileStore.load());
    setInput("");
    setError("");

    setMessages([
        {
        role: "assistant",
        text: "Hello! I'm Scholaria, your financial assistance guide. Ask me about scholarships, bursaries and grants available to Singapore university students.",
        suggestions: [
            "What financial schemes are suitable for me?",
            "Show me available bursaries",
            "What documents do I need?",
        ],
        },
    ]);
    }

  async function sendMessage(message: string) {
    const question = message.trim();

    if (!question || loading) return;

    setInput("");
    setError("");
    setMessages((previous) => [
      ...previous,
      { role: "user", text: question },
    ]);
    setLoading(true);

    try {
      const response = await api.chat(question, profile);
      // Save the updated student profile returned by the backend
      if (response.profile) setProfile(response.profile);

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text: response.reply,
          schemes: response.schemes ?? [],
          suggestions: response.suggestions ?? [],
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(input);
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:py-14">
      <div className="mb-8 space-y-3">
        <p className="font-mono text-xs uppercase tracking-wide text-muted">
          SCHOLARIA · FINANCIAL ASSISTANCE GUIDE
        </p>
        <h1 className="font-serif text-4xl sm:text-5xl">
          Ask Scholaria
        </h1>
        <p className="max-w-2xl text-muted">
          Not sure which financial schemes you can apply for? Tell me about
          your situation and I&apos;ll help you explore relevant assistance.
        </p>
      </div>

      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <div>
            <h2 className="font-medium">Your conversation</h2>
            <p className="text-xs text-muted">
            {fromForm
              ? `Using your answers from the form (${profile?.university ?? ""}). Nothing is saved.`
              : "Rule-based financial assistance recommendations. Nothing is saved."}
            </p>
        </div>

        <div className="flex items-center gap-3">
            <button
            type="button"
            onClick={startNewChat}
            disabled={loading}
            className="rounded-lg border border-line px-3 py-2 text-xs transition hover:bg-surface-2 disabled:opacity-50"
            >
            + New Chat
            </button>

            <span className="rounded-full bg-ok-bg px-3 py-1 text-xs text-ok">
            Online
            </span>
        </div>
        </div>
        <div
          className="flex min-h-[420px] max-h-[650px] flex-col gap-5 overflow-y-auto p-4 sm:p-6"
          aria-live="polite"
        >
          {messages.map((message, index) => (
            <div
              key={index}
              className={`flex ${
                message.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              <div className="max-w-[90%] space-y-3 sm:max-w-[85%]">
                <div
                  className={`whitespace-pre-line rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    message.role === "user"
                      ? "rounded-br-sm bg-brand text-brand-ink"
                      : "rounded-bl-sm bg-surface-2 text-ink"
                  }`}
                >
                  {message.text}
                </div>

                {message.schemes && message.schemes.length > 0 && (
                  <div className="space-y-3">
                    {message.schemes.map((scheme) => (
                      <div
                        key={scheme.id}
                        className="rounded-xl border border-line bg-white p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h3 className="font-medium">{scheme.name}</h3>
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs ${
                              scheme.status === "likely_meets"
                                ? "bg-ok-bg text-ok"
                                : scheme.status === "needs_info"
                                  ? "bg-info-bg text-info"
                                  : "bg-no-bg text-no"
                            }`}
                          >
                            {scheme.status === "likely_meets"
                              ? "Likely meets"
                              : scheme.status === "needs_info"
                                ? "Needs more information"
                                : "Doesn't match your details"}
                          </span>
                        </div>

                        {scheme.reasons.length > 0 && (
                          <div className="mt-3">
                            <p className="text-xs font-medium text-muted">
                              WHY IT MATCHED
                            </p>
                            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">
                              {scheme.reasons.map((reason, i) => (
                                <li key={i}>{reason}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {scheme.missing.length > 0 && (
                          <div className="mt-3">
                            <p className="text-xs font-medium text-muted">
                              INFORMATION STILL NEEDED
                            </p>
                            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">
                              {scheme.missing.map((item, i) => (
                                <li key={i}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="mt-3">
                          <p className="text-xs font-medium text-muted">
                            REQUIRED DOCUMENTS
                          </p>
                          {scheme.required_documents.length > 0 ? (
                            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">
                              {scheme.required_documents.map((doc, i) => (
                                <li key={i}>{doc}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-1 text-sm text-muted">
                              No document list is currently available in our
                              records. Check the official scheme page.
                            </p>
                          )}
                        </div>

                        <div className="mt-4 flex flex-wrap gap-4 text-sm">
                          <Link
                            href={`/awards/${encodeURIComponent(scheme.id)}`}
                            className="font-medium underline underline-offset-4"
                          >
                            Rules and evidence
                          </Link>
                          {scheme.source_url && (
                            <a
                              href={scheme.source_url}
                              target="_blank"
                              rel="noreferrer"
                              className="font-medium underline underline-offset-4"
                            >
                              Official source
                            </a>
                          )}
                          {scheme.application_url && (
                            <a
                              href={scheme.application_url}
                              target="_blank"
                              rel="noreferrer"
                              className="font-medium underline underline-offset-4"
                            >
                              Application page
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {message.suggestions && message.suggestions.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {message.suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        disabled={loading}
                        onClick={() => void sendMessage(suggestion)}
                        className="rounded-full border border-line px-3 py-2 text-xs transition hover:border-ink hover:bg-surface-2 disabled:opacity-50"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="self-start rounded-2xl bg-surface-2 px-4 py-3 text-sm text-muted">
              Scholaria is thinking...
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="border-t border-line px-5 py-3 text-sm text-no">
            {error}
          </p>
        )}

        <form
          onSubmit={handleSubmit}
          className="flex gap-2 border-t border-line p-4"
        >
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask about financial assistance..."
            aria-label="Your message"
            className="field flex-1"
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="rounded-xl bg-brand px-5 py-2 text-sm font-medium text-brand-ink transition hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Send
          </button>
        </form>
      </section>

      <p className="mt-4 text-sm">
        Prefer to look through everything yourself?{" "}
        <Link href="/awards" className="font-medium underline underline-offset-4">
          Browse all awards →
        </Link>
      </p>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        Scholaria provides guidance based on published scheme criteria and
        available records. Recommendations are not guarantees of approval.
        Always verify eligibility and document requirements with the official
        provider.
      </p>
    </div>
  );
}
