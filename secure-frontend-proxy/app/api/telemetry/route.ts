// app/api/telemetry/route.ts
// A never-ending SSE stream for the admin dashboard.

import { connection } from "next/server";
import { cookies } from "next/headers";
import { getRecentTelemetry, subscribeTelemetry } from "@/lib/telemetry";
import { isValidSession, SESSION_COOKIE } from "@/lib/auth";

export async function GET(req: Request) {
  await connection(); // run for every request, never pre-build

  // Defense in depth: check the login HERE too, not only in proxy.ts.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await isValidSession(token))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) =>
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));

      send("snapshot", getRecentTelemetry());
      const unsubscribe = subscribeTelemetry((e) => send("request", e));
      const heartbeat = setInterval(() => controller.enqueue(encoder.encode(": ping\n\n")), 15000);

      cleanup = () => {
        unsubscribe();
        clearInterval(heartbeat);
      };
      req.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}