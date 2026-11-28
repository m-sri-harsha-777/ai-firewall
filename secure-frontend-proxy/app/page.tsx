import ChatWorkspace from "@/components/ChatWorkspace";

export default function Home() {
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 p-6">
      <h1 className="text-xl font-semibold text-center mb-4">🛡️ Secure Frontend Proxy</h1>
      <ChatWorkspace />
    </main>
  );
}