import { redirect } from "next/navigation";
import {
  developmentCredentials,
  getSession,
} from "../../lib/auth";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getSession()) redirect("/");
  const hint = developmentCredentials
    ? `Yerel geliştirme: ${developmentCredentials.username} / ${developmentCredentials.password}`
    : undefined;
  return (
    <main className="grid min-h-screen place-items-center bg-[#1b1b1b] px-5 text-white">
      <section className="w-full max-w-md rounded-xl border border-white/10 bg-[#262626] p-7 shadow-2xl">
        <p className="text-xs font-bold tracking-[0.22em] text-white/45">LOM</p>
        <h1 className="mt-4 text-3xl font-semibold">Özel kütüphanene gir</h1>
        <p className="mt-2 text-sm leading-6 text-white/55">
          Hazırlanan novel ve bölümler yalnızca bu oturumdan erişilebilir.
        </p>
        <LoginForm developmentHint={hint} />
      </section>
    </main>
  );
}
