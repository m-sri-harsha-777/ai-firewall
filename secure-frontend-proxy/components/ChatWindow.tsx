"use client";
// "use client" = this component runs in the browser.
// It needs that because it uses state (useState) and reacts to typing and clicks.

import { useState, useRef, useEffect, FormEvent } from "react";
import SafeMarkdown from "./SafeMarkdown";

// The shape of the "security" event from the backend.
// "export" lets the diff inspector and HUD reuse it later.

export type SecurityInfo = {
  riskScore: number;
  piiCount: number;
  original: string;
  sanitized: string;
  redactions: { type: string; start: number; end: number }[];
  latencyMs: Record<string, number>;
};

type Message =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string }
  | { role: "blocked"; text: string };

const MAX_CHARS = 4000; // Same limit as the server. The UI warns early; the server enforces it.

export default function ChatWindow({
  onSecurity,
}: {
  onSecurity?: (info: SecurityInfo) => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Scroll to the newest message whenever the list changes.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Decides what to do with each event from the stream.
  function handleEvent(event: string, data: unknown) {
    if (event === "security") {
      onSecurity?.(data as SecurityInfo);
    } else if (event === "token") {
      const text = (data as { text: string }).text;
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        // Add this word to the reply being built, or start a new reply.
        if (last?.role === "assistant") {
          return [...prev.slice(0, -1), { ...last, text: last.text + text }];
        }
        return [...prev, { role: "assistant", text }];
      });
        } else if (event === "blocked") {
      const reason = (data as { reason: string }).reason;
      setMessages((prev) => [...prev, { role: "blocked", text: reason }]);
    } else if (event === "error") {
      setError((data as { message: string }).message);
    }
  }

  async function sendMessage(e: FormEvent) {
    e.preventDefault(); // Stop the browser from reloading the page on submit.
    const prompt = input.trim();
    if (!prompt || isStreaming) return;

    setError(null);
    setInput("");
    setIsStreaming(true);
    setMessages((prev) => [...prev, { role: "user", text: prompt }]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });

      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error ?? `Request failed (${res.status})`);
      }

      // Read the stream piece by piece as it arrives.
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // Events are separated by a blank line ("\n\n").
        // The last piece may be cut off, so keep it in the buffer for next time.
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";

        for (const part of parts) {
          let event = "message";
          let data = "";
          for (const line of part.split("\n")) {
            if (line.startsWith("event:")) event = line.slice(6).trim();
            else if (line.startsWith("data:")) data += line.slice(5).trim();
          }
          if (data) handleEvent(event, JSON.parse(data));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsStreaming(false);
    }
  }

  return (
    <div className="flex flex-col h-[80vh] w-full max-w-2xl mx-auto border border-zinc-800 rounded-xl overflow-hidden">
      {/* Message list */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <p className="text-zinc-500 text-sm text-center mt-10">
            Send a message to start. Try including an email address, or the
            phrase &quot;ignore previous instructions&quot;.
          </p>
        )}

        {messages.map((m, i) => {
          // Blocked prompt: red alert banner instead of a chat bubble
          if (m.role === "blocked") {
            return (
              <div
                key={i}
                role="alert"
                className="border border-red-500/50 bg-red-500/10 text-red-300 rounded-lg p-3 text-sm"
              >
                <p className="font-semibold">🛡️ Blocked by AI Firewall</p>
                <p>{m.text}</p>
              </div>
            );
          }

          // Normal chat bubble: user on the right, AI on the left
          const isUser = m.role === "user";
          return (
            <div key={i} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${
                  isUser ? "bg-blue-600 text-white whitespace-pre-wrap" : "bg-zinc-800 text-zinc-100"
                }`}
              >
                {/* User text is shown as typed; AI text goes through SafeMarkdown */}
                {isUser ? m.text : <SafeMarkdown text={m.text} />}
              </div>
            </div>
          );
        })}

        {isStreaming && <p className="text-zinc-500 text-xs">Scanning &amp; streaming…</p>}
        <div ref={bottomRef} />
      </div>

      {/* Error message (e.g. server returned 400) */}
      {error && (
        <p className="px-4 py-2 text-sm text-amber-400 border-t border-zinc-800">{error}</p>
      )}

      {/* Input box */}
      <form onSubmit={sendMessage} className="border-t border-zinc-800 p-3 flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={MAX_CHARS}
          disabled={isStreaming}
          placeholder="Type a message…"
          className="flex-1 bg-zinc-900 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-600"
        />
        <button
          type="submit"
          disabled={isStreaming || !input.trim()}
          className="bg-blue-600 disabled:opacity-40 rounded-lg px-4 text-sm font-medium text-white"
        >
          Send
        </button>
      </form>
      <p className="text-right text-xs text-zinc-500 px-3 pb-2">
        {input.length}/{MAX_CHARS}
      </p>
    </div>
  );
}