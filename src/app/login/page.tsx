import type { Metadata } from "next";
import { Sparkles } from "lucide-react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6">
      <div className="w-full max-w-sm space-y-8">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-card ring-1 ring-foreground/10">
            <Sparkles className="size-7 text-amber-300" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Hábitos</h1>
          <p className="text-sm text-muted-foreground">Entrá para seguir con tu día.</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
