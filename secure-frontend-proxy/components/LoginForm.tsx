"use client";

import { useState, FormEvent } from "react";

export default function LoginForm() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error ?? "Login failed.");
        return;
      }
      // Go back to the page the user wanted, but ONLY if it's on our own site.
      const from = new URLSearchParams(window.location.search).get("from");
      const safeFrom = from && from.startsWith("/") && !from.startsWith("//") ? from : "/dashboard";
      window.location.href = safeFrom;
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto mt-24 w-full max-w-sm space-y-4 rounded-xl border border-zinc-800 p-6">
      <h1 className="text-lg font-semibold">🔐 Admin login</h1>
      <input
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Admin password"
        className="w-full rounded-lg bg-zinc-900 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-600"
      />
      {error && <p className="text-sm text-amber-400">{error}</p>}
      <button
        type="submit"
        disabled={loading || !password}
        className="w-full rounded-lg bg-blue-600 py-2 text-sm font-medium text-white disabled:opacity-40"
      >
        {loading ? "Checking…" : "Log in"}
      </button>
    </form>
  );
}