import LoginForm from "@/components/LoginForm";

export const metadata = { title: "Admin login - Secure Frontend Proxy" };

export default function LoginPage() {
  return (
    <main className="min-h-screen bg-zinc-950 p-6 text-zinc-100">
      <LoginForm />
    </main>
  );
}