import ReactMarkdown, { type Components } from "react-markdown";

// We replace the default way react-markdown displays images and links.
const components: Components = {
  // 1. Never load images from the AI's reply.
  //    Show a notice with the website's name instead, so reviewers can see what was blocked.
  img: ({ src, alt }) => {
    let host = "unknown source";
    try {
      host = new URL(String(src)).hostname;
    } catch {
      /* not a valid URL, keep "unknown source" */
    }
    return (
      <span className="inline-block my-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-xs text-amber-300">
        🚫 Image blocked from {host}
        {alt ? ` (“${alt}”)` : ""}
      </span>
    );
  },

  // 2. Only allow normal http/https links. Anything else (javascript:, data:, ...) becomes plain text.
  a: ({ href, children }) => {
    const isSafe = typeof href === "string" && /^https?:\/\//i.test(href);
    if (!isSafe) {
      return <span className="underline decoration-dotted" title="Unsafe link removed">{children}</span>;
    }
    return (
      <a
        href={href}
        target="_blank"                     // open in a new tab
        rel="noopener noreferrer nofollow"  // the new tab can't control your page or see where it came from
        className="text-blue-400 underline"
      >
        {children}
      </a>
    );
  },
};

export default function SafeMarkdown({ text }: { text: string }) {
  return (
    // These classes give lists, code and paragraphs some basic styling,
    // because Tailwind removes the browser's default styles.
    <div className="[&_p]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_code]:rounded [&_code]:bg-black/40 [&_code]:px-1 [&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-black/40 [&_pre]:p-3">
      {/* 3. skipHtml: drop any raw HTML (<script>, <img onerror>, ...) completely */}
      <ReactMarkdown components={components} skipHtml>
        {text}
      </ReactMarkdown>
    </div>
  );
}