// app/api/chat/route.ts
// BFF: validates the request, forwards it to the FastAPI security engine,
// and streams the engine's SSE response straight back to the browser.

import { publishTelemetry } from "@/lib/telemetry";

type SecurityEvent = {
  riskScore: number;
  sanitized: string;
  redactions: { type: string; start: number; end: number }[];
  latencyMs: Record<string, number>;
};

// Watches the stream as it passes through, without changing or delaying it,
// so the admin dashboard gets a privacy-safe summary of each request.
function telemetryTap() {
  const decoder = new TextDecoder();
  let buffer = "";
  let security: SecurityEvent | null = null;
  let blocked = false;
  let published = false;

  const publish = () => {
    if (published || !security) return;
    published = true;
    const total = Object.values(security.latencyMs).reduce((sum, ms) => sum + ms, 0);
    publishTelemetry({
      id: crypto.randomUUID(),
      time: new Date().toISOString(),
      riskScore: security.riskScore,
      piiCount: security.redactions.length,
      piiTypes: [...new Set(security.redactions.map((r) => r.type))],
      blocked,
      totalLatencyMs: Math.round(total * 100) / 100,
      preview: security.sanitized.slice(0, 80), // cleaned text only, never the raw prompt
    });
  };

  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      controller.enqueue(chunk); // 1. pass the bytes on to the browser immediately

      // 2. then read a copy to spot the events we care about
      buffer += decoder.decode(chunk, { stream: true });
      const parts = buffer.split("\n\n");
      buffer = parts.pop() ?? "";
      for (const part of parts) {
        let event = "";
        let data = "";
        for (const line of part.split("\n")) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) data += line.slice(5).trim();
        }
        try {
          if (event === "security") security = JSON.parse(data);
          else if (event === "blocked") {
            blocked = true;
            publish();
          } else if (event === "done") publish();
        } catch {
          /* a malformed event must never break the user's stream */
        }
      }
    },
    flush() {
      publish(); // stream ended early (e.g. user closed the tab): still record it
    },
  });
}

export async function POST(req: Request) {
  // 1. Validate the input here too. Never pass junk on to the backend.
  let prompt: unknown;
  try {
    ({ prompt } = await req.json());
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }
  if (typeof prompt !== "string" || prompt.length === 0 || prompt.length > 4000) {
    return Response.json({ error: "Prompt must be 1–4000 characters." }, { status: 400 });
  }

  const engineUrl = process.env.SECURITY_ENGINE_URL;
  const internalKey = process.env.INTERNAL_API_KEY;
  if (!engineUrl || !internalKey) {
    return Response.json({ error: "Server is not configured." }, { status: 500 });
  }

  // 2. Forward to FastAPI with a NEW, minimal set of headers.
  //    The browser's cookies and other headers are deliberately NOT copied.
  let upstream: Response;
  try {
    upstream = await fetch(`${engineUrl}/v1/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Key": internalKey,
      },
      body: JSON.stringify({ prompt }),
      signal: req.signal, // if the user leaves, stop the backend work too
    });
  } catch {
    // Fail CLOSED: no engine = no chat. Never skip the security scan.
    return Response.json(
      { error: "Security engine is unavailable. Please try again shortly." },
      { status: 503 }
    );
  }

  if (!upstream.ok || !upstream.body) {
    // Log the details on the server, show the user a generic message.
    console.error("Security engine error:", upstream.status, await upstream.text().catch(() => ""));
    return Response.json({ error: "The security engine rejected the request." }, { status: 502 });
  }

  // 3. Stream the engine's response through to the browser.
  return new Response(upstream.body.pipeThrough(telemetryTap()), {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}