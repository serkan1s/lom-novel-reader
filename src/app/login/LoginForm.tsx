"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { loginAction, type LoginState } from "./actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="mt-2 h-12 w-full rounded-md bg-[#f32d2d] px-4 font-semibold text-black transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? "Giriş yapılıyor…" : "Giriş yap"}
    </button>
  );
}

export function LoginForm({
  developmentHint,
}: {
  developmentHint?: string;
}) {
  const initialState: LoginState = {};
  const [state, action] = useActionState(loginAction, initialState);
  return (
    <form action={action} className="mt-7 space-y-4">
      <label className="block">
        <span className="mb-2 block text-sm text-white/65">Kullanıcı adı</span>
        <input
          name="username"
          autoComplete="username"
          required
          className="h-12 w-full rounded-md border border-white/15 bg-black/20 px-4 outline-none transition focus:border-white/45"
        />
      </label>
      <label className="block">
        <span className="mb-2 block text-sm text-white/65">Parola</span>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="h-12 w-full rounded-md border border-white/15 bg-black/20 px-4 outline-none transition focus:border-white/45"
        />
      </label>
      {state.error ? (
        <p role="alert" className="rounded-md border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-100">
          {state.error}
        </p>
      ) : null}
      <SubmitButton />
      {developmentHint ? (
        <p className="text-center text-xs text-white/40">{developmentHint}</p>
      ) : null}
    </form>
  );
}
