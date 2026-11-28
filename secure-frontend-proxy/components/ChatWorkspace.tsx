"use client";

import { useState } from "react";
import ChatWindow, { type SecurityInfo } from "./ChatWindow";
import RedactionDiff from "./RedactionDiff";
import SecurityHUD, { type HistoryPoint } from "./SecurityHUD";

export default function ChatWorkspace() {
  const [security, setSecurity] = useState<SecurityInfo | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);

  // Runs every time a "security" event arrives from the stream.
  function handleSecurity(info: SecurityInfo) {
    setSecurity(info);
    setHistory((prev) => {
      const risk = Math.round(info.riskScore * 100);
      const n = (prev[prev.length - 1]?.n ?? 0) + 1;
      // Keep only the last 20 prompts so the chart stays readable.
      return [...prev, { n, risk, highRisk: risk >= 70 }].slice(-20);
    });
  }

  return (
    // Side by side on wide screens, stacked on phones.
    <div className="mx-auto flex max-w-6xl flex-col gap-4 lg:flex-row">
      <div className="min-w-0 flex-1">
        <ChatWindow onSecurity={handleSecurity} />
      </div>
      <aside className="space-y-4 lg:w-96">
        <RedactionDiff info={security} />
        <SecurityHUD info={security} history={history} />
      </aside>
    </div>
  );
}