"use server";

import { redirect } from "next/navigation";
import type { ActionState } from "@/components/action-form";
import { login, logout } from "@/lib/auth";

export async function loginAction(data: FormData): Promise<ActionState> {
  const email = String(data.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const password = String(data.get("password") ?? "").slice(0, 200);
  if (!email || !password) return { error: "Completá el email y la clave." };
  const { error } = await login(email, password);
  if (error) return { error };
  redirect("/");
}

export async function logoutAction() {
  await logout();
  redirect("/login");
}
