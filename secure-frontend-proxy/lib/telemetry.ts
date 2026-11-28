// lib/telemetry.ts
// An in-memory store of recent requests, plus a notifier for live listeners.
// Runs on the server only.

import { EventEmitter } from "node:events";

// What the admin dashboard is allowed to see. Note: NO raw prompt.
export type TelemetryEvent = {
  id: string;
  time: string;           // when the request happened (ISO format)
  riskScore: number;      // 0–1
  piiCount: number;
  piiTypes: string[];     // e.g. ["EMAIL", "PHONE"], never the values
  blocked: boolean;
  totalLatencyMs: number;
  preview: string;        // first 80 characters of the CLEANED text
};

// Store everything on globalThis so all API routes share ONE copy.
// (In dev, Next.js can load a module more than once; this prevents two separate lists.)
const g = globalThis as typeof globalThis & {
  __telemetry?: { bus: EventEmitter; recent: TelemetryEvent[] };
};
if (!g.__telemetry) {
  const bus = new EventEmitter();
  bus.setMaxListeners(100); // allow up to 100 dashboard tabs at once
  g.__telemetry = { bus, recent: [] };
}
const store = g.__telemetry;

// Called by /api/chat after every security scan.
export function publishTelemetry(event: TelemetryEvent) {
  store.recent.push(event);
  if (store.recent.length > 50) store.recent.shift(); // keep only the last 50
  store.bus.emit("event", event);
}

// Called when a dashboard first connects, to show what already happened.
export function getRecentTelemetry() {
  return [...store.recent];
}

// Called by /api/telemetry to hear about new requests. Returns an "unsubscribe" function.
export function subscribeTelemetry(listener: (e: TelemetryEvent) => void) {
  store.bus.on("event", listener);
  return () => {
    store.bus.off("event", listener);
  };
}