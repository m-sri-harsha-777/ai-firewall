"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SecurityInfo } from "./ChatWindow";

// One entry per prompt, for the history chart.
export type HistoryPoint = { n: number; risk: number; highRisk: boolean };

// Friendly names for the check keys the backend sends.
const CHECK_LABELS: Record<string, string> = {
  injectionCheck: "Injection check",
  piiScan: "PII scan",
};

const RISK_THRESHOLD = 70; // % at or above which a prompt counts as high risk

// Chart styling: one series color, quiet grid and axes, dark tooltip.
const SERIES = "#38bdf8";
const GRID = "#27272a";
const AXIS = { fill: "#a1a1aa", fontSize: 11 };
const tooltipStyle = {
  contentStyle: { background: "#18181b", border: "1px solid #3f3f46", borderRadius: 8, fontSize: 12 },
  labelStyle: { color: "#a1a1aa" },
  itemStyle: { color: "#f4f4f5" },
};

// Status = icon + word + color, so it's never color-only.
function riskLevel(percent: number) {
  if (percent >= RISK_THRESHOLD)
    return { label: "High", icon: "⛔", bar: "bg-red-500", badge: "bg-red-500/15 text-red-300 ring-red-500/40" };
  if (percent >= 40)
    return { label: "Medium", icon: "⚠️", bar: "bg-amber-500", badge: "bg-amber-500/15 text-amber-300 ring-amber-500/40" };
  return { label: "Low", icon: "✅", bar: "bg-emerald-500", badge: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/40" };
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-zinc-900 p-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="text-lg font-semibold text-zinc-100">{value}</p>
    </div>
  );
}

export default function SecurityHUD({
  info,
  history,
}: {
  info: SecurityInfo | null;
  history: HistoryPoint[];
}) {
  const [open, setOpen] = useState(true);

  const latency = info
    ? Object.entries(info.latencyMs).map(([key, ms]) => ({ name: CHECK_LABELS[key] ?? key, ms }))
    : [];
    const totalMs = Math.round(latency.reduce((sum, d) => sum + d.ms, 0) * 100) / 100;
  const riskPercent = info ? Math.round(info.riskScore * 100) : 0;
  const level = riskLevel(riskPercent);
  const highRiskCount = history.filter((h) => h.highRisk).length;

  return (
    <div className="rounded-xl border border-zinc-800 text-sm">
      {/* Header doubles as the collapse button */}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between p-4 font-semibold"
      >
        <span>📊 Security &amp; Latency HUD</span>
        <span className="text-xs font-normal text-zinc-400">{open ? "Hide ▲" : "Show ▼"}</span>
      </button>

      {open && (
        <div className="space-y-4 px-4 pb-4">
          {!info ? (
            <p className="text-zinc-500">Metrics appear after your first message.</p>
          ) : (
            <>
              {/* 1. Headline: injection risk */}
              <div className="rounded-lg bg-zinc-900 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-zinc-500">Prompt injection risk</p>
                  <span className={`rounded px-2 py-0.5 text-xs ring-1 ${level.badge}`}>
                    {level.icon} {level.label}
                  </span>
                </div>
                <p className="mt-1 text-2xl font-semibold text-zinc-100">{riskPercent}%</p>
                <div
                  className="mt-2 h-2 rounded-full bg-zinc-800"
                  role="meter"
                  aria-label="Prompt injection risk"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={riskPercent}
                >
                  <div className={`h-2 rounded-full ${level.bar}`} style={{ width: `${riskPercent}%` }} />
                </div>
              </div>

              {/* 2. Small number tiles */}
              <div className="grid grid-cols-3 gap-2">
                <Stat label="PII found" value={String(info.piiCount)} />
                <Stat label="Overhead" value={`${totalMs} ms`} />
                <Stat label="High risk" value={`${highRiskCount}/${history.length}`} />
              </div>

              {/* 3. Bar chart: time per check */}
              <section>
                <h3 className="mb-1 text-xs uppercase tracking-wide text-zinc-500">
                  Time per security check (latest)
                </h3>
                <div className="h-28">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={latency} layout="vertical" margin={{ top: 0, right: 48, bottom: 0, left: 0 }}>
                      <CartesianGrid horizontal={false} stroke={GRID} />
                      <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} unit=" ms" />
                      <YAxis type="category" dataKey="name" width={100} tick={AXIS} axisLine={false} tickLine={false} />
                      <Tooltip
                        {...tooltipStyle}
                        cursor={{ fill: "rgba(255,255,255,0.04)" }}
                        formatter={(v) => [`${v} ms`, "Time"]}
                      />
                      <Bar dataKey="ms" fill={SERIES} barSize={14} radius={[0, 4, 4, 0]}>
                        <LabelList dataKey="ms" position="right" fill="#d4d4d8" fontSize={11} formatter={(v) => `${v} ms`} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              {/* 4. Line chart: risk over time */}
              <section>
                <h3 className="mb-1 text-xs uppercase tracking-wide text-zinc-500">Risk score per prompt</h3>
                <div className="h-36">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={history} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
                      <CartesianGrid vertical={false} stroke={GRID} />
                      <XAxis dataKey="n" tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(n) => `#${n}`} />
                      <YAxis
                        domain={[0, 100]}
                        ticks={[0, 50, 100]}
                        width={40}
                        tick={AXIS}
                        axisLine={false}
                        tickLine={false}
                        unit="%"
                      />
                      <ReferenceLine
                        y={RISK_THRESHOLD}
                        stroke="#f87171"
                        strokeDasharray="4 4"
                        label={{ value: "Block threshold", fill: "#f87171", fontSize: 10, position: "insideTopRight" }}
                      />
                      <Tooltip
                        {...tooltipStyle}
                        cursor={{ stroke: "#52525b" }}
                        labelFormatter={(n) => `Prompt #${n}`}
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
            </>
          )}
        </div>
      )}
    </div>
  );
}