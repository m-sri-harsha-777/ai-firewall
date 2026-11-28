import SecurityDashboard from "@/components/SecurityDashboard";

export const metadata = { title: "Security Dashboard – Secure Frontend Proxy" };

export default function DashboardPage() {
  return (
    <main className="min-h-screen bg-zinc-950 p-6 text-zinc-100">
      <SecurityDashboard />
    </main>
  );
}