import type { ReactNode } from "react";
import type { SecurityInfo } from "./ChatWindow";

// One color per type of sensitive data. Any unknown type gets grey.
const COLORS: Record<string, string> = {
  EMAIL: "bg-amber-500/25 text-amber-200 ring-amber-500/50",
  PHONE: "bg-purple-500/25 text-purple-200 ring-purple-500/50",
};
const colorFor = (type: string) => COLORS[type] ?? "bg-zinc-500/25 text-zinc-200 ring-zinc-500/50";

function Highlight({ type, children }: { type: string; children: ReactNode }) {
  return (
    <mark title={type} className={`rounded px-0.5 ring-1 ${colorFor(type)}`}>
      {children}
    </mark>
  );
}

export default function RedactionDiff({ info }: { info: SecurityInfo | null }) {
  if (!info) {
    return (
      <div className="rounded-xl border border-zinc-800 p-4 text-sm text-zinc-500">
        Send a message to see what the firewall changed before it reached the AI.
      </div>
    );
  }

  const { original, sanitized, redactions } = info;

  // LEFT side: cut the original text at each redaction position,
  // and wrap the sensitive parts in a highlight.
  const originalParts: ReactNode[] = [];
  let pos = 0;
  redactions.forEach((r, i) => {
    originalParts.push(original.slice(pos, r.start));
    originalParts.push(
      <Highlight key={i} type={r.type}>
        {original.slice(r.start, r.end)}
      </Highlight>
    );
    pos = r.end;
  });
  originalParts.push(original.slice(pos));

  // RIGHT side: split the cleaned text around [SOMETHING_REDACTED] tags
  // and highlight each tag in the matching color.
  const sanitizedParts = sanitized.split(/(\[[A-Z]+_REDACTED\])/g).map((part, i) => {
    const match = part.match(/^\[([A-Z]+)_REDACTED\]$/);
    return match ? (
      <Highlight key={i} type={match[1]}>
        {part}
      </Highlight>
    ) : (
      part
    );
  });

  const types = [...new Set(redactions.map((r) => r.type))];

  return (
    <div className="rounded-xl border border-zinc-800 p-4 space-y-4 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">🔍 Redaction Diff</h2>
        <span className="text-xs text-zinc-400">
          {redactions.length} item{redactions.length === 1 ? "" : "s"} masked
        </span>
      </div>

      <section>
        <h3 className="mb-1 text-xs uppercase tracking-wide text-zinc-500">What you typed</h3>
        <p className="whitespace-pre-wrap break-words rounded-lg bg-zinc-900 p-3">{originalParts}</p>
      </section>

      <section>
        <h3 className="mb-1 text-xs uppercase tracking-wide text-zinc-500">What the AI received</h3>
        <p className="whitespace-pre-wrap break-words rounded-lg bg-zinc-900 p-3">{sanitizedParts}</p>
      </section>

      {types.length > 0 && (
        <div className="flex flex-wrap gap-2 text-xs">
          {types.map((t) => (
            <span key={t} className={`rounded px-2 py-0.5 ring-1 ${colorFor(t)}`}>
              {t}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}