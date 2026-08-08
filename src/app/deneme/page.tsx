import Link from "next/link";

export default function DenemePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#1c1c1c] px-6 text-white">
      <section className="w-full max-w-xl rounded-2xl border border-white/10 bg-[#272727] p-8 text-center shadow-[0_20px_70px_rgba(0,0,0,0.25)]">
        <p className="text-xs font-black tracking-[0.25em] text-[#f32d2d]">
          LOM
        </p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight">
          Deneme sayfası
        </h1>
        <p className="mt-4 text-sm leading-6 text-white/50">
          Bu sayfa ChatGPT tarafından GitHub bağlantısı üzerinden oluşturuldu.
        </p>
        <div className="mt-8 rounded-xl border border-white/10 bg-black/15 px-4 py-3 text-sm text-white/70">
          /deneme başarıyla çalışıyor 🎉
        </div>
        <Link
          href="/"
          className="mt-7 inline-flex rounded-md bg-white px-5 py-3 font-semibold text-black transition hover:bg-[#f32d2d]"
        >
          Ana sayfaya dön
        </Link>
      </section>
    </main>
  );
}
