import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthCard } from "@/components/auth-card";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <AuthCard title="Sign in">
      <Suspense>
        <LoginForm />
      </Suspense>
      <p className="mt-6 border-t border-line pt-4 text-muted">Accounts are created by an admin. Ask them for an invite.</p>
    </AuthCard>
  );
}
