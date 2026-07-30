"use server";

import { redirect } from "next/navigation";
import { login } from "../../lib/auth";

export type LoginState = {
  error?: string;
};

export async function loginAction(
  _state: LoginState,
  formData: FormData
): Promise<LoginState> {
  const username = String(formData.get("username") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!username.trim() || !password) {
    return { error: "Kullanıcı adı ve parola gerekli." };
  }
  const result = await login(username, password);
  if (!result.ok) return { error: result.message };
  redirect("/");
}
