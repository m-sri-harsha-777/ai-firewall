"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import LogoutButton from "./LogoutButton";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TelemetryEvent } from "@/lib/telemetry";

const MAX_EVENTS = 50;
const SERIES = "#38bdf8";
const GRID = "#27272a";
const AXIS = { fill: "#a1a1aa", fontSize: 11 };

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-zinc-100">{value}</p>
    </div>
  );
}

export default function SecurityDashboard() {
  const [events, setEvents] = useState<TelemetryEvent[]>([]);
  const [connected, setConnected] = useState(false);

  // Open the live stream once when the page loads; close it when leaving.
  useEffect(() => {
    const source = new EventSource("/api/telemetry");
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false); // the browser retries by itself

    source.addEventListener("snapshot", (e) => {
      setEvents(JSON.parse((e as MessageEvent).data));
    });
    source.addEventListener("request", (e) => {
      const event: TelemetryEvent = JSON.parse((e as MessageEvent).data);
      setEvents((prev) => [...prev, event].slice(-MAX_EVENTS));
    });

    return () => source.close();
  }, []);

  // Summary numbers
  const total = events.length;
  const blocked = events.filter((e) => e.blocked).length;
  const piiMasked = events.reduce((sum, e) => sum + e.piiCount, 0);
  const avgMs = total ? Math.round(events.reduce((sum, e) => sum + e.totalLatencyMs, 0) / total) : 0;
  const chartData = events.map((e, i) => ({ n: i + 1, risk: Math.round(e.riskScore * 100) }));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">🛡️ Security Dashboard</h1>
          <p className="text-sm text-zinc-500">Live telemetry for the last {MAX_EVENTS} requests</p>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span className={connected ? "text-emerald-400" : "text-amber-400"}>
            {connected ? "● Live" : "○ Reconnecting…"}
          </span>
          <Link href="/" className="text-blue-400 underline">
            ← Back to chat
          </Link>
                    <Link href="/" className="text-blue-400 underline">
            ← Back to chat
          </Link>
          <LogoutButton />
        </div>
      </div>

      {/* Summary tiles */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Requests" value={String(total)} />
        <Stat label="Blocked" value={String(blocked)} />
        <Stat label="PII items masked" value={String(piiMasked)} />
        <Stat label="Avg security overhead" value={`${avgMs} ms`} />
      </div>

      {/* Risk over time */}
      <section className="rounded-xl border border-zinc-800 p-4">
        <h2 className="mb-2 text-xs uppercase tracking-wide text-zinc-500">Risk score per request</h2>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="n" tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(n) => `#${n}`} />
              <YAxis domain={[0, 100]} ticks={[0, 50, 100]} width={40} tick={AXIS} axisLine={false} tickLine={false} unit="%" />
              <ReferenceLine
                y={70}
                stroke="#f87171"
                strokeDasharray="4 4"
                label={{ value: "Block threshold", fill: "#f87171", fontSize: 10, position: "insideTopLeft" }}
              />
              <Tooltip
                contentStyle={{ background: "#18181b", border: "1px solid #3f3f46", borderRadius: 8, fontSize: 12 }}
                labelStyle={{ color: "#a1a1aa" }}
                itemStyle={{ color: "#f4f4f5" }}
                cursor={{ stroke: "#52525b" }}
                labelFormatter={(n) => `Request #${n}`}
                formatter={(v) => [`${v}%`, "Risk"]}
              />
              <Line
                type="linear"
                dataKey="risk"
                stroke={SERIES}
                strokeWidth={2}
                dot={{ r: 4, fill: SERIES, stroke: "#09090b", strokeWidth: 2 }}
                activeDot={{ r: 6 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Audit log table, newest first */}
      <section className="rounded-xl border border-zinc-800">
        <h2 className="p-4 text-xs uppercase tracking-wide text-zinc-500">Audit log</h2>
        {total === 0 ? (
          <p className="px-4 pb-4 text-sm text-zinc-500">
            No requests yet. Send a message from the chat page and it will appear here instantly.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-y border-zinc-800 text-xs text-zinc-500">
                <tr>
                  <th className="px-4 py-2 font-medium">Time</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium">Risk</th>
                  <th className="px-4 py-2 font-medium">PII</th>
                  <th className="px-4 py-2 font-medium">Overhead</th>
                  <th className="px-4 py-2 font-medium">Prompt (redacted)</th>
                </tr>
              </thead>
              <tbody>
                {[...events].reverse().map((e) => (
                  <tr key={e.id} className="border-b border-zinc-900">
                    <td className="whitespace-nowrap px-4 py-2 text-zinc-400">
                      {new Date(e.time).toLocaleTimeString()}
                    </td>
                    <td className="px-4 py-2">
                      {e.blocked ? (
                        <span className="rounded bg-red-500/15 px-2 py-0.5 text-xs text-red-300 ring-1 ring-red-500/40">
                          ⛔ Blocked
                        </span>
                      ) : (
                        <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300 ring-1 ring-emerald-500/40">
                          ✅ Allowed
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2">{Math.round(e.riskScore * 100)}%</td>
                    <td className="px-4 py-2 text-zinc-400">{e.piiTypes.length ? e.piiTypes.join(", ") : "—"}</td>
                    <td className="px-4 py-2 text-zinc-400">{e.totalLatencyMs} ms</td>
                    <td className="max-w-xs truncate px-4 py-2 text-zinc-300" title={e.preview}>
                      {e.preview}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}